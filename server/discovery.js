/**
 * 服务发现（Docker-Panel 同思路）：自动识别 Docker 容器与本机监听端口，
 * 按服务类型匹配名称 / 图标，前端一键生成导航卡片。
 * 只做只读探测，不改任何容器；Docker 不可用时降级为本机端口扫描。
 */
const http = require('node:http');
const os = require('node:os');
const fs = require('node:fs');
const { execFileSync } = require('node:child_process');

const CONTAINER_CACHE_TTL = 10 * 1000;
let containerCache = null;
const detailCache = new Map();

/* ---------------- Docker ---------------- */

function dockerTarget() {
  const host = process.env.DOCKER_HOST || '';
  if (host.startsWith('unix://')) return { socketPath: host.slice(7) };
  if (host.startsWith('tcp://') || host.startsWith('http://')) {
    const parsed = new URL(host.replace(/^tcp:\/\//, 'http://'));
    return { host: parsed.hostname, port: Number(parsed.port) || 2375 };
  }
  if (host) return { host, port: 2375 };
  return { socketPath: '/var/run/docker.sock' };
}

function dockerError(err) {
  const code = err && err.code;
  const target = dockerTarget();
  const where = target.socketPath || `${target.host}:${target.port}`;
  if (code === 'ENOENT') {
    return `未找到 Docker socket（${where}）：请在 compose 中挂载 /var/run/docker.sock，或设置 DOCKER_HOST`;
  }
  if (code === 'EACCES' || code === 'EPERM') {
    return `没有权限访问 Docker socket（${where}）：请确认容器用户可读写该 socket（compose 已默认挂载并处理权限）`;
  }
  if (code === 'ECONNREFUSED') return `无法连接 Docker（${where}）：Docker 服务未运行或未监听该地址`;
  if (code === 'ETIMEDOUT') return `连接 Docker 超时（${where}）`;
  return (err && err.message) || 'Docker 请求失败';
}

function dockerGet(path, timeout = 2500) {
  return new Promise((resolve, reject) => {
    const req = http.request(
      { ...dockerTarget(), path, method: 'GET', timeout },
      (res) => {
        let body = '';
        res.setEncoding('utf8');
        res.on('data', (chunk) => {
          body += chunk;
          if (body.length > 2 * 1024 * 1024) req.destroy(new Error('Docker 响应过大'));
        });
        res.on('end', () => {
          if (res.statusCode !== 200) return reject(new Error(`Docker API 返回 ${res.statusCode}`));
          try {
            resolve(JSON.parse(body));
          } catch {
            reject(new Error('Docker API 返回格式错误'));
          }
        });
      }
    );
    req.on('timeout', () => req.destroy(Object.assign(new Error('Docker API 超时'), { code: 'ETIMEDOUT' })));
    req.on('error', reject);
    req.end();
  });
}

async function listContainers(all = true) {
  const now = Date.now();
  if (containerCache && containerCache.expires > now && containerCache.all === all) return containerCache.items;
  const list = await dockerGet(`/containers/json?all=${all ? 1 : 0}`);
  if (!Array.isArray(list)) throw new Error('Docker API 返回格式错误');
  const items = list.map((item) => ({
    id: String(item.Id || '').slice(0, 12),
    name: String((item.Names && item.Names[0]) || '').replace(/^\//, ''),
    image: String(item.Image || ''),
    state: String(item.State || ''),
    labels: item.Labels || {},
    // host 网络的容器在列表接口里没有端口映射，需要靠详情接口补暴露端口
    networkMode: String((item.HostConfig && item.HostConfig.NetworkMode) || ''),
    ports: Array.isArray(item.Ports)
      ? item.Ports.map((p) => ({
          privatePort: p.PrivatePort,
          publicPort: p.PublicPort,
          type: p.Type,
          ip: p.IP
        }))
      : []
  }));
  containerCache = { items, expires: now + CONTAINER_CACHE_TTL, all };
  detailCache.clear();
  return items;
}

/** 容器详情（含 Config.ExposedPorts / HostConfig.NetworkMode），带短缓存；失败返回 null。 */
async function getContainerDetail(id) {
  if (!id) return null;
  const now = Date.now();
  const cached = detailCache.get(id);
  if (cached && cached.expires > now) return cached.data;
  try {
    const data = await dockerGet(`/containers/${encodeURIComponent(id)}/json`);
    detailCache.set(id, { data, expires: now + CONTAINER_CACHE_TTL });
    return data;
  } catch {
    return null;
  }
}

async function getDockerSummary() {
  try {
    const list = await listContainers(true);
    return {
      total: list.length,
      running: list.filter((c) => c.state === 'running').length
    };
  } catch {
    return null;
  }
}

/* ---------------- 本机监听端口 ---------------- */

function linuxListeningPorts() {
  const ports = new Set();
  for (const file of ['/proc/net/tcp', '/proc/net/tcp6']) {
    let text = '';
    try {
      text = fs.readFileSync(file, 'utf8');
    } catch {
      continue;
    }
    for (const line of text.split('\n').slice(1)) {
      const cols = line.trim().split(/\s+/);
      if (cols.length < 4 || cols[3] !== '0A') continue; // 0A = LISTEN
      const port = parseInt(cols[1].split(':').pop(), 16);
      if (Number.isInteger(port) && port > 0) ports.add(port);
    }
  }
  return [...ports];
}

function netstatListeningPorts() {
  const ports = new Set();
  try {
    if (process.platform === 'win32') {
      const out = execFileSync('netstat', ['-ano', '-p', 'tcp'], { encoding: 'utf8', timeout: 4000 });
      for (const line of out.split(/\r?\n/)) {
        const m = /^\s*TCP\s+\S+:(\d+)\s+\S+\s+LISTENING/i.exec(line);
        if (m) ports.add(Number(m[1]));
      }
    } else {
      const out = execFileSync('lsof', ['-nP', '-iTCP', '-sTCP:LISTEN'], { encoding: 'utf8', timeout: 4000 });
      for (const line of out.split('\n').slice(1)) {
        const m = /:(\d+)\s+\(LISTEN\)/.exec(line);
        if (m) ports.add(Number(m[1]));
      }
    }
  } catch {
    /* 命令不存在或无权限时返回空 */
  }
  return [...ports];
}

async function listListeningPorts() {
  if (process.platform === 'linux') {
    const ports = linuxListeningPorts();
    if (ports.length) return { ports, reason: '' };
    // 容器里拿不到 /proc/net/tcp 时再退回 netstat
  }
  const fallback = netstatListeningPorts();
  return {
    ports: fallback,
    reason: fallback.length ? '' : '无法读取本机监听端口（缺少 /proc/net/tcp 或 netstat/lsof）'
  };
}

/* ---------------- 服务指纹 ---------------- */

const SERVICE_PATTERNS = [
  { key: 'qbittorrent', name: 'qBittorrent', re: /qbittorrent|qbit/i, ports: [8080, 8090] },
  { key: 'transmission', name: 'Transmission', re: /transmission/i, ports: [9091] },
  { key: 'aria2', name: 'Aria2', re: /aria2|ariang/i, ports: [6800, 8080] },
  { key: 'jellyfin', name: 'Jellyfin', re: /jellyfin/i, ports: [8096] },
  { key: 'plex', name: 'Plex', re: /plex/i, ports: [32400] },
  { key: 'emby', name: 'Emby', re: /emby/i, ports: [8096] },
  { key: 'navidrome', name: 'Navidrome', re: /navidrome/i, ports: [4533] },
  { key: 'alist', name: 'AList', re: /alist/i, ports: [5244] },
  { key: 'immich', name: 'Immich', re: /immich/i, ports: [2283] },
  { key: 'photoprism', name: 'PhotoPrism', re: /photoprism/i, ports: [2342] },
  { key: 'syncthing', name: 'Syncthing', re: /syncthing/i, ports: [8384] },
  { key: 'portainer', name: 'Portainer', re: /portainer(?!.*agent)/i, ports: [9000, 9443] },
  { key: 'dockge', name: 'Dockge', re: /dockge/i, ports: [5001] },
  { key: 'dozzle', name: 'Dozzle', re: /dozzle/i, ports: [8080] },
  { key: 'gitea', name: 'Gitea', re: /gitea/i, ports: [3000] },
  { key: 'gitlab', name: 'GitLab', re: /gitlab/i, ports: [80, 8929] },
  { key: 'nextcloud', name: 'Nextcloud', re: /nextcloud/i, ports: [80, 8080] },
  { key: 'owncloud', name: 'ownCloud', re: /owncloud/i, ports: [80, 8080] },
  { key: 'grafana', name: 'Grafana', re: /grafana/i, ports: [3000] },
  { key: 'prometheus', name: 'Prometheus', re: /prometheus/i, ports: [9090] },
  { key: 'uptime-kuma', name: 'Uptime Kuma', re: /uptime-kuma/i, ports: [3001] },
  { key: 'vaultwarden', name: 'Vaultwarden', re: /vaultwarden|bitwarden/i, ports: [80, 8080] },
  { key: 'homeassistant', name: 'Home Assistant', re: /home-?assistant|\bhomeassistant\b/i, ports: [8123] },
  { key: 'zigbee2mqtt', name: 'Zigbee2MQTT', re: /zigbee2mqtt/i, ports: [8080] },
  { key: 'node-red', name: 'Node-RED', re: /node-?red/i, ports: [1880] },
  { key: 'esphome', name: 'ESPHome', re: /esphome/i, ports: [6052] },
  { key: 'frigate', name: 'Frigate', re: /frigate/i, ports: [5000, 8971] },
  { key: 'open-webui', name: 'Open WebUI', re: /open-?webui/i, ports: [8080, 3000] },
  { key: 'ollama', name: 'Ollama', re: /ollama/i, ports: [11434] },
  { key: 'adguard', name: 'AdGuard Home', re: /adguard/i, ports: [3000, 80] },
  { key: 'pihole', name: 'Pi-hole', re: /pihole|pi-hole/i, ports: [80, 8080] },
  { key: 'memosp', name: 'Memos', re: /memos/i, ports: [5230] },
  { key: 'halo', name: 'Halo', re: /halo/i, ports: [8090] },
  { key: 'wordpress', name: 'WordPress', re: /wordpress/i, ports: [80] },
  { key: 'calibre-web', name: 'Calibre-Web', re: /calibre-?web/i, ports: [8083] },
  { key: 'qinglong', name: '青龙', re: /qinglong|qinglong-panel/i, ports: [5700] },
  { key: 'moviepilot', name: 'MoviePilot', re: /moviepilot/i, ports: [3000] },
  { key: 'nastools', name: 'NAStool', re: /nastool/i, ports: [3000] },
  { key: 'ddns-go', name: 'DDNS-GO', re: /ddns-?go/i, ports: [9876] },
  { key: 'lucky', name: 'Lucky', re: /lucky/i, ports: [16601] },
  { key: 'caddy', name: 'Caddy', re: /caddy/i, ports: [80, 443] },
  { key: 'traefik', name: 'Traefik', re: /traefik/i, ports: [80, 8080] },
  { key: 'nginx', name: 'Nginx', re: /nginx|nginx-proxy-manager/i, ports: [80, 443, 81] },
  { key: 'minio', name: 'MinIO', re: /minio/i, ports: [9000, 9001] }
];

// 依赖组件：数据库 / 缓存 / 消息队列，默认不勾选
const DEPENDENCY_RE = /mysql|mariadb|postgres|postgresql|redis|mongo|memcached|elasticsearch|kafka|rabbitmq|zookeeper|influxdb|clickhouse|etcd|consul|minio/i;
// 监控 / 代理类容器，通常不需要生成卡片
const AGENT_RE = /portainer.*agent|watchtower|autoheal|cadvisor|node-exporter|docker-socket-proxy|traefik-forward|cloudflared/i;

function identify({ image = '', name = '', port = 0 }) {
  const text = `${image} ${name}`;
  for (const item of SERVICE_PATTERNS) {
    if (item.re.test(text)) {
      return { key: item.key, name: item.name, dependency: false, confidence: 'high', ports: item.ports };
    }
  }
  if (DEPENDENCY_RE.test(text)) {
    const label = (image.split(/[/:]/).filter(Boolean).pop() || name || '数据库').replace(/^\w/, (c) => c.toUpperCase());
    return { key: 'dependency', name: label, dependency: true, confidence: 'high', ports: [] };
  }
  if (AGENT_RE.test(text)) {
    return { key: 'agent', name: name || '监控组件', dependency: true, confidence: 'low', ports: [] };
  }
  return null;
}

// 端口指纹（本机端口扫描时用；也用于 Docker 多端口时挑选主端口）
const PORT_SERVICES = {
  80: { key: 'web', name: 'Web 服务' },
  443: { key: 'web', name: 'HTTPS 服务' },
  3000: { key: 'gitea', name: 'Gitea' },
  5244: { key: 'alist', name: 'AList' },
  8096: { key: 'jellyfin', name: 'Jellyfin' },
  32400: { key: 'plex', name: 'Plex' },
  9090: { key: 'prometheus', name: 'Prometheus' },
  9091: { key: 'transmission', name: 'Transmission' },
  8123: { key: 'homeassistant', name: 'Home Assistant' },
  8384: { key: 'syncthing', name: 'Syncthing' },
  2283: { key: 'immich', name: 'Immich' },
  11434: { key: 'ollama', name: 'Ollama' },
  5380: { key: 'web', name: 'HTTP 服务' }
};

// 常见 Web 端口：没有指纹命中、但明显是服务的端口也列出来（低置信度）
const COMMON_WEB_PORTS = new Set([
  80, 443, 8000, 8008, 8009, 8080, 8081, 8082, 8088, 8090, 8091, 8181, 8443, 8888, 9000, 9001, 9002, 9080,
  9090, 9200, 9443, 10000, 15672, 18080, 3000, 3001, 5000, 5001, 5244, 5678, 7000, 8083, 8096, 8123
]);

const IGNORE_PORTS = new Set([22, 53, 111, 139, 445, 631, 5353]);

function lanIp() {
  const interfaces = os.networkInterfaces();
  const candidates = [];
  for (const list of Object.values(interfaces)) {
    for (const item of list || []) {
      if (item.family === 'IPv4' && !item.internal && !item.address.startsWith('169.254.')) candidates.push(item.address);
    }
  }
  candidates.sort((a, b) => Number(/^192\.168\./.test(b)) - Number(/^192\.168\./.test(a)));
  return candidates[0] || '127.0.0.1';
}

function normalizeUrlKey(url) {
  return String(url || '')
    .trim()
    .replace(/\/+$/, '')
    .toLowerCase();
}

function makeUrl(port) {
  return `${port === 443 ? 'https' : 'http'}://${lanIp()}:${port}`;
}

function pickDockerPort(container, identified, { exposedPorts = [], listening = [] } = {}) {
  const tcp = (container.ports || []).filter((p) => p.type === 'tcp' && p.publicPort);
  const preferred = (identified && identified.ports) || [];
  if (tcp.length) {
    for (const port of preferred) {
      const hit = tcp.find((p) => p.publicPort === port);
      if (hit) return hit.publicPort;
    }
    const webLike = tcp.filter((p) => COMMON_WEB_PORTS.has(p.publicPort));
    if (webLike.length) return webLike.sort((a, b) => a.publicPort - b.publicPort)[0].publicPort;
    return tcp.sort((a, b) => a.publicPort - b.publicPort)[0].publicPort;
  }

  // host 网络 / 未发布端口的容器：用暴露端口或服务指纹的默认端口，
  // 并尽量要求在宿主监听端口列表里能看到，避免给出打不开的地址。
  const listeningSet = new Set(listening);
  const usable = (port) =>
    Number.isInteger(port) && port > 0 && port < 65536 && (listeningSet.size === 0 || listeningSet.has(port));

  const exposed = [...new Set(exposedPorts.map(Number))].filter(usable);
  if (exposed.length) {
    for (const port of preferred) if (exposed.includes(port)) return port;
    const webLike = exposed.filter((port) => COMMON_WEB_PORTS.has(port));
    if (webLike.length) return Math.min(...webLike);
    return Math.min(...exposed);
  }
  const fallback = preferred.filter(usable);
  if (fallback.length) return fallback[0];
  return 0;
}

/**
 * 汇总候选服务。existingUrls 用于标记「已存在」（前端默认不勾选）。
 * 返回 { docker, ports, lanIp, candidates }，任何来源失败都只降级不抛错。
 */
async function discover({ existingUrls = [] } = {}) {
  const existing = new Set(existingUrls.map(normalizeUrlKey));
  const candidates = [];
  const seen = new Set();
  const ownPort = Number(process.env.PORT) || 3456;

  const docker = { available: false, reason: '', count: 0 };
  const ports = { available: false, reason: '', count: 0 };

  // 监听端口先扫出来：host 网络容器没有端口映射，需要用监听端口 + 指纹端口判断
  const listening = await listListeningPorts();

  // 1. Docker 容器
  let containers = [];
  try {
    containers = await listContainers(false);
    docker.available = true;
    docker.count = containers.length;
  } catch (err) {
    docker.reason = dockerError(err);
  }

  const dockerPorts = new Set();
  for (const container of containers) {
    if (container.state && container.state !== 'running') continue;
    const identified = identify({ image: container.image, name: container.name });
    if (identified && identified.key === 'agent') continue;

    // 列表接口拿不到端口映射时（典型是 host 网络），再取一次容器详情
    let detail = null;
    const hasPublicPort = (container.ports || []).some((p) => p.type === 'tcp' && p.publicPort);
    if (!hasPublicPort) detail = await getContainerDetail(container.id);
    const exposedPorts = [
      ...Object.keys((detail && detail.Config && detail.Config.ExposedPorts) || {}).map((key) => parseInt(key, 10)),
      ...(container.ports || []).map((p) => p.privatePort)
    ].filter((port) => Number.isInteger(port) && port > 0);

    const port = pickDockerPort(container, identified, { exposedPorts, listening: listening.ports });
    if (!port) continue;
    dockerPorts.add(port);

    const url = makeUrl(port);
    if (seen.has(url)) continue;
    seen.add(url);

    const name = identified ? identified.name : container.name || `服务 ${port}`;
    candidates.push({
      key: `docker:${container.id || container.name}`,
      name,
      url,
      icon: `${url}/favicon.ico`,
      description: identified ? `Docker 容器 · ${container.image}` : `Docker 容器 · ${container.name}`,
      source: 'docker',
      container: container.name,
      image: container.image,
      port,
      dependency: !!(identified && identified.dependency),
      confidence: identified && !identified.dependency ? 'high' : 'low',
      exists: existing.has(normalizeUrlKey(url))
    });
  }

  // 2. 本机监听端口（跳过已被 Docker 映射的端口）
  if (listening.ports.length) {
    ports.available = true;
    ports.count = listening.ports.length;
  } else {
    ports.reason = listening.reason || '没有发现正在监听的端口';
  }

  for (const port of listening.ports) {
    if (port === ownPort || IGNORE_PORTS.has(port) || port > 49151) continue;
    if (dockerPorts.has(port)) continue;
    const known = PORT_SERVICES[port];
    if (!known && !COMMON_WEB_PORTS.has(port)) continue;
    const url = makeUrl(port);
    if (seen.has(url)) continue;
    seen.add(url);
    const name = known ? known.name : `端口 ${port}`;
    candidates.push({
      key: `port:${port}`,
      name,
      url,
      icon: `${url}/favicon.ico`,
      description: `本机监听端口 ${port}`,
      source: 'port',
      container: '',
      image: '',
      port,
      dependency: false,
      confidence: known ? 'high' : 'low',
      exists: existing.has(normalizeUrlKey(url))
    });
  }

  // 高置信度在前，已存在的靠后
  candidates.sort((a, b) => {
    if (a.exists !== b.exists) return Number(a.exists) - Number(b.exists);
    if (a.confidence !== b.confidence) return a.confidence === 'high' ? -1 : 1;
    return a.port - b.port;
  });

  return { docker, ports, lanIp: lanIp(), candidates };
}

module.exports = {
  discover,
  getDockerSummary,
  identify,
  listListeningPorts,
  listContainers,
  pickDockerPort,
  dockerTarget,
  dockerError
};
