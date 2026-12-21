/**
 * 首页系统状态板：CPU / 内存 / 磁盘 / 运行时长 / 网卡地址 / 容器数。
 * 全部使用 Node 内置模块，容器里采不到的项返回 null（附 error），不抛异常。
 */
const os = require('node:os');
const fs = require('node:fs');
const path = require('node:path');
const { execFileSync } = require('node:child_process');
const { DATA_DIR } = require('./db');

function readText(file) {
  try {
    return fs.readFileSync(file, 'utf8').trim();
  } catch {
    return '';
  }
}

/* ---------------- CPU ---------------- */

function cpuTimes() {
  let idle = 0;
  let total = 0;
  for (const cpu of os.cpus()) {
    const t = cpu.times || {};
    idle += t.idle || 0;
    total += (t.user || 0) + (t.nice || 0) + (t.sys || 0) + (t.idle || 0) + (t.irq || 0);
  }
  return { idle, total };
}

let lastCpu = null;

/** 两次采样之间的使用率；首次调用没有历史样本时返回 null。 */
function cpuUsage() {
  const now = cpuTimes();
  if (!lastCpu || now.total <= lastCpu.total) {
    lastCpu = now;
    return null;
  }
  const totalDelta = now.total - lastCpu.total;
  const idleDelta = now.idle - lastCpu.idle;
  lastCpu = now;
  return Math.max(0, Math.min(100, Math.round((1 - idleDelta / totalDelta) * 100)));
}

/* ---------------- 内存（优先 cgroup，容器里才准） ---------------- */

function cgroupMemory() {
  // cgroup v2
  const maxV2 = readText('/sys/fs/cgroup/memory.max');
  const curV2 = readText('/sys/fs/cgroup/memory.current');
  if (maxV2 && curV2 && maxV2 !== 'max') {
    const total = Number(maxV2);
    const used = Number(curV2);
    if (Number.isFinite(total) && total > 0 && Number.isFinite(used)) return { total, used };
  }
  // cgroup v1
  const maxV1 = readText('/sys/fs/cgroup/memory/memory.limit_in_bytes');
  const curV1 = readText('/sys/fs/cgroup/memory/memory.usage_in_bytes');
  if (maxV1 && curV1) {
    const total = Number(maxV1);
    const used = Number(curV1);
    // v1 在未限制时返回一个接近 2^63 的超大值，视为未限制
    if (Number.isFinite(total) && total > 0 && total < 4 * 1024 ** 4 && Number.isFinite(used)) {
      return { total, used };
    }
  }
  return null;
}

function memoryInfo() {
  const cg = cgroupMemory();
  if (cg) return cg;
  const total = os.totalmem();
  const free = os.freemem();
  return { total, used: Math.max(0, total - free) };
}

/* ---------------- 磁盘 ---------------- */

function diskInfo(target) {
  try {
    if (typeof fs.statfsSync !== 'function') return null;
    const stat = fs.statfsSync(target);
    const total = Number(stat.bsize) * Number(stat.blocks);
    const free = Number(stat.bsize) * Number(stat.bavail);
    if (!Number.isFinite(total) || total <= 0) return null;
    return { path: target, total, used: Math.max(0, total - free), free, percent: Math.round(((total - free) / total) * 100) };
  } catch {
    return null;
  }
}

/* ---------------- 网络地址 ---------------- */

function isPrivateIPv4(ip) {
  return /^10\./.test(ip) || /^192\.168\./.test(ip) || /^172\.(1[6-9]|2\d|3[01])\./.test(ip);
}

function networkAddresses() {
  const ipv4 = [];
  const ipv6 = [];
  const interfaces = os.networkInterfaces();
  for (const list of Object.values(interfaces)) {
    for (const item of list || []) {
      if (item.internal) continue;
      if (item.family === 'IPv4' && !item.address.startsWith('169.254.')) ipv4.push(item.address);
      if (item.family === 'IPv6' && !item.address.toLowerCase().startsWith('fe80')) ipv6.push(item.address);
    }
  }
  // 内网地址排前面，方便直接复制
  ipv4.sort((a, b) => Number(isPrivateIPv4(b)) - Number(isPrivateIPv4(a)));
  return { ipv4, ipv6 };
}

/* ---------------- 全部磁盘 ---------------- */

// 只保留真实文件系统，过滤 proc / sysfs / overlay / tmpfs 等虚拟挂载
const REAL_FS = new Set([
  'ext2', 'ext3', 'ext4', 'xfs', 'btrfs', 'vfat', 'fat', 'fat32', 'exfat', 'ntfs', 'ntfs3', 'fuseblk',
  'zfs', 'f2fs', 'jfs', 'reiserfs', 'nilfs2', 'bcachefs', 'hfs', 'hfsplus', 'apfs', 'udf', 'iso9660'
]);

function statAt(fsPath, meta) {
  try {
    if (typeof fs.statfsSync !== 'function') return null;
    const stat = fs.statfsSync(fsPath);
    const total = Number(stat.bsize) * Number(stat.blocks);
    const free = Number(stat.bsize) * Number(stat.bavail);
    if (!Number.isFinite(total) || total <= 0) return null;
    const used = Math.max(0, total - Math.max(0, free));
    return {
      ...meta,
      total,
      used,
      free: Math.max(0, free),
      percent: Math.round((used / total) * 100)
    };
  } catch {
    return null;
  }
}

function decodeMountField(value) {
  return String(value || '').replace(/\\([0-7]{3})/g, (_, oct) => String.fromCharCode(parseInt(oct, 8)));
}

function readLinuxMounts(file) {
  let content = '';
  try {
    content = fs.readFileSync(file, 'utf8');
  } catch {
    return null;
  }
  return content
    .split('\n')
    .slice(1)
    .map((line) => {
      const cols = line.trim().split(/\s+/);
      if (cols.length < 3) return null;
      return {
        device: decodeMountField(cols[0]),
        mount: decodeMountField(cols[1]),
        fstype: cols[2]
      };
    })
    .filter(Boolean);
}

function linuxDisks() {
  // 容器里只读挂载宿主机根目录到 /host 时，宿主磁盘会以 /host/... 这类挂载点出现在 /proc/mounts 中
  const mounts = readLinuxMounts('/proc/mounts');
  if (mounts) {
    const skipMount = /^\/(proc|sys|dev|run|tmp|snap|boot|etc|var\/run|var\/lib\/docker|var\/lib\/containerd|sbin)(\/|$)/;
    const seen = new Set();
    const out = [];
    for (const entry of mounts) {
      if (!REAL_FS.has(entry.fstype)) continue;
      if (!entry.device.startsWith('/dev/') && !['zfs', 'btrfs'].includes(entry.fstype)) continue;

      let realMount = entry.mount;
      let target = entry.mount;
      if (realMount === '/host') {
        realMount = '/';
        target = '/host';
      } else if (realMount.startsWith('/host/')) {
        realMount = realMount.slice(5);
        target = entry.mount;
      } else if (realMount !== '/' && fs.existsSync(`/host${realMount}`)) {
        target = `/host${realMount}`;
      }
      if (!realMount.startsWith('/') || skipMount.test(realMount)) continue;

      try {
        // 排除 /etc/hosts、/sbin/docker-init 这类单文件 bind mount
        if (!fs.statSync(target).isDirectory()) continue;
      } catch {
        continue;
      }

      const key = entry.device || realMount;
      if (seen.has(key)) continue;
      seen.add(key);
      const info = statAt(target, {
        device: entry.device,
        mount: realMount,
        fstype: entry.fstype,
        label: realMount === '/' ? '系统盘' : realMount
      });
      if (info) out.push(info);
    }
    out.sort((a, b) => {
      if (a.mount === '/') return -1;
      if (b.mount === '/') return 1;
      return a.mount.localeCompare(b.mount, undefined, { numeric: true });
    });
    if (out.length) return out;
  }

  // 兜底：至少展示数据目录所在磁盘
  const fallback = statAt(DATA_DIR, {
    device: '数据盘',
    mount: DATA_DIR,
    fstype: '',
    label: '数据盘'
  });
  return fallback ? [fallback] : [];
}

function windowsDisks() {
  const out = [];
  for (const letter of 'CDEFGHIJKLMNOPQRSTUVWXYZ') {
    const root = `${letter}:\\`;
    try {
      if (!fs.existsSync(root)) continue;
    } catch {
      continue;
    }
    const info = statAt(root, {
      device: `${letter}:`,
      mount: `${letter}:\\`,
      fstype: '',
      label: `本地磁盘 (${letter}:)`
    });
    if (info) out.push(info);
  }
  return out;
}

function dfDisks() {
  try {
    const text = execFileSync('df', ['-Pk'], { encoding: 'utf8', timeout: 5000 });
    const seen = new Set();
    const out = [];
    for (const line of text.split('\n').slice(1)) {
      const cols = line.trim().split(/\s+/);
      if (cols.length < 6 || !cols[0].startsWith('/dev/')) continue;
      if (seen.has(cols[0])) continue;
      seen.add(cols[0]);
      const mount = cols.slice(5).join(' ');
      const info = statAt(mount, {
        device: cols[0],
        mount,
        fstype: '',
        label: mount === '/' ? '系统盘' : mount
      });
      if (info) out.push(info);
    }
    return out;
  } catch {
    return [];
  }
}

function listDisks() {
  if (process.platform === 'linux') return linuxDisks();
  if (process.platform === 'win32') return windowsDisks();
  return dfDisks();
}

/* ---------------- 组装 ---------------- */

async function getSystemStatus({ containers = null } = {}) {
  // 首次请求补一次 120ms 采样，避免 CPU 使用率第一屏一直是 null
  let usage = cpuUsage();
  if (usage === null) {
    await new Promise((resolve) => setTimeout(resolve, 120));
    usage = cpuUsage();
  }

  const mem = memoryInfo();
  const disk = diskInfo(DATA_DIR);
  const addresses = networkAddresses();

  return {
    hostname: os.hostname(),
    platform: process.platform,
    arch: os.arch(),
    node: process.version,
    uptime: Math.round(os.uptime()),
    processUptime: Math.round(process.uptime()),
    cpu: {
      cores: os.cpus().length,
      usage,
      load: os.loadavg().map((n) => Math.round(n * 100) / 100)
    },
    memory: {
      total: mem.total,
      used: mem.used,
      percent: mem.total > 0 ? Math.round((mem.used / mem.total) * 100) : null
    },
    disk,
    addresses,
    containers,
    timestamp: new Date().toISOString()
  };
}

module.exports = { getSystemStatus, listDisks, networkAddresses, isPrivateIPv4 };
