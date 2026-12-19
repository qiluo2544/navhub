/**
 * NavHub 导航面板 —— 后端服务入口
 * 仅依赖 express + Node.js 内置模块（node:sqlite / node:crypto / fetch）。
 */
const path = require('node:path');
const fs = require('node:fs');
const crypto = require('node:crypto');
const express = require('express');

const { db, DATA_DIR, getSetting, setSetting, hashPassword } = require('./db');
const { createToken, verifyToken, verifyPassword } = require('./auth');
const { checkAllSites, getStatuses } = require('./monitor');
const { getWeather, testProvider, providerKeys, normalizeProvider } = require('./weather');
const { getSystemStatus, listDisks } = require('./system');
const { discover, getDockerSummary } = require('./discovery');
const pkg = require('./package.json');

const app = express();
app.disable('x-powered-by');
if (process.env.TRUST_PROXY === '1') app.set('trust proxy', 1);

/* ================= 基础工具 ================= */

class HttpError extends Error {
  constructor(status, message) {
    super(message);
    this.status = status;
  }
}

function badRequest(res, message) {
  return res.status(400).json({ error: message });
}

function text(value, { label = '内容', max = 200, required = false } = {}) {
  const out = String(value ?? '').trim();
  if (required && !out) throw new HttpError(400, `${label}不能为空`);
  if (out.length > max) throw new HttpError(400, `${label}不能超过 ${max} 个字符`);
  return out;
}

const SCHEME_RE = /^[a-z][a-z0-9+.-]*:/i;

/**
 * 只允许 http(s) 地址，避免把 javascript:/data: 写进导航卡片。
 * 未填写协议时自动补 https://；图标 / 背景图额外允许本站 /uploads/ 路径。
 */
function httpUrl(value, { label = '地址', allowUpload = false, placeholder = false } = {}) {
  let raw = String(value ?? '').trim();
  if (!raw) throw new HttpError(400, `${label}不能为空`);

  if (allowUpload && raw.startsWith('/uploads/')) {
    if (!/^\/uploads\/[A-Za-z0-9._-]+$/.test(raw)) {
      throw new HttpError(400, `${label}路径不合法`);
    }
    return raw;
  }

  if (!SCHEME_RE.test(raw)) raw = `https://${raw}`;

  let parsed;
  try {
    parsed = new URL(placeholder ? raw.replaceAll('{query}', 'navhub') : raw);
  } catch {
    throw new HttpError(400, `${label}格式不正确`);
  }
  if (!['http:', 'https:'].includes(parsed.protocol)) {
    throw new HttpError(400, `${label}只支持 http/https 地址`);
  }
  if (parsed.username || parsed.password) {
    throw new HttpError(400, `${label}不能包含账号密码`);
  }
  // placeholder 形式需要保留字面量 {query}，其余地址统一输出规范化后的 href。
  return placeholder ? raw : parsed.href;
}

function iconValue(value) {
  const raw = String(value ?? '').trim();
  if (!raw) return '';
  return httpUrl(raw, { label: '图标地址', allowUpload: true });
}

// 形如 localhost:3000 / 192.168.1.100:8080 的写法不能当成协议，否则内网地址会被拒绝。
const HOST_PORT_RE = /^[a-z0-9-]+(?:\.[a-z0-9-]+)*:\d+(?:[/?#]|$)/i;

/** 内网地址（可选）：未写协议时按 http 补全（内网服务绝大多数是 http）。 */
function lanUrl(value) {
  const raw = String(value ?? '').trim();
  if (!raw) return '';
  if (/^https?:\/\//i.test(raw)) return httpUrl(raw, { label: '内网地址' });
  return httpUrl(`http://${raw.replace(/^\/\//, '')}`, { label: '内网地址' });
}

/**
 * 按指定协议规范化地址：字段只接受 http 或 https。
 * 未写协议时自动补全；写成了另一种协议时改写成本字段的协议。
 */
function schemeUrl(value, scheme, { label = '地址' } = {}) {
  let raw = String(value ?? '').trim().replace(/^\/\//, '');
  if (!raw) return '';
  if (HOST_PORT_RE.test(raw)) {
    raw = `${scheme}://${raw}`;
  } else if (/^https?:\/\//i.test(raw)) {
    raw = raw.replace(/^https?:\/\//i, `${scheme}://`);
  } else if (!SCHEME_RE.test(raw)) {
    raw = `${scheme}://${raw}`;
  }
  return httpUrl(raw, { label });
}

/**
 * 解析网站地址：优先读取 url_http / url_https 两份地址，
 * 兼容旧接口的单一 url 字段（带协议按协议归位，未带协议按 https 处理）。
 * 返回的 url 是主地址：有 https 用 https，否则用 http。
 */
function resolveSiteUrls(body = {}, row = null) {
  const dual = body.url_http !== undefined || body.url_https !== undefined;
  let urlHttp = '';
  let urlHttps = '';

  if (dual) {
    urlHttp = schemeUrl(body.url_http, 'http', { label: 'http 地址' });
    urlHttps = schemeUrl(body.url_https, 'https', { label: 'https 地址' });
    if (!urlHttp && !urlHttps) throw new HttpError(400, 'http 地址与 https 地址至少填写一个');
  } else if (body.url !== undefined || !row) {
    const raw = String(body.url ?? '').trim();
    if (!raw) throw new HttpError(400, '网站地址不能为空');
    if (/^http:\/\//i.test(raw)) urlHttp = httpUrl(raw, { label: '网站地址' });
    else urlHttps = schemeUrl(raw, 'https', { label: '网站地址' });
  } else {
    urlHttp = row.url_http || '';
    urlHttps = row.url_https || '';
    if (!urlHttp && !urlHttps) {
      const legacy = String(row.url || '').trim();
      if (!legacy) throw new HttpError(400, '网站地址不能为空');
      if (/^http:\/\//i.test(legacy)) urlHttp = legacy;
      else urlHttps = legacy;
    }
  }

  return { urlHttp, urlHttps, url: urlHttps || urlHttp };
}

function normalizeAccent(value) {
  const color = String(value ?? '').trim();
  if (!/^#[0-9a-fA-F]{6}$/.test(color)) {
    throw new HttpError(400, '主题色必须是 #RRGGBB 格式');
  }
  return color.toLowerCase();
}

/** 自定义天气 API 地址：允许 {city}/{lat}/{lon}/{key} 占位符，只接受 http/https。 */
function customWeatherUrl(value) {
  const raw = String(value ?? '').trim();
  if (!raw) return '';
  if (raw.length > 300) throw new HttpError(400, '自定义 API 地址不能超过 300 个字符');
  if (!/^https?:\/\//i.test(raw)) {
    throw new HttpError(400, '自定义 API 地址必须以 http:// 或 https:// 开头');
  }
  let parsed;
  try {
    parsed = new URL(raw.replace(/\{(city|lat|lon|key)\}/g, 'navhub'));
  } catch {
    throw new HttpError(400, '自定义 API 地址格式不正确');
  }
  if (!['http:', 'https:'].includes(parsed.protocol)) {
    throw new HttpError(400, '自定义 API 地址只支持 http/https');
  }
  if (parsed.username || parsed.password) {
    throw new HttpError(400, '自定义 API 地址不能包含账号密码');
  }
  return raw;
}

function weatherCustomOptions() {
  return {
    url: getSetting('weatherCustomUrl', ''),
    key: getSetting('weatherCustomKey', '')
  };
}

function reorderList(ids, { label = '排序数据' } = {}) {
  if (!Array.isArray(ids)) throw new HttpError(400, `${label}必须是数组`);
  const out = ids.map(Number);
  if (out.some((id) => !Number.isInteger(id) || id <= 0)) {
    throw new HttpError(400, `${label}包含无效 ID`);
  }
  return out;
}

function transaction(fn) {
  db.exec('BEGIN IMMEDIATE');
  try {
    const result = fn();
    db.exec('COMMIT');
    return result;
  } catch (err) {
    try {
      db.exec('ROLLBACK');
    } catch {
      /* ignore */
    }
    throw err;
  }
}

/* ================= 安全响应头 ================= */

app.use((req, res, next) => {
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('X-Frame-Options', 'DENY');
  res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
  res.setHeader('Permissions-Policy', 'camera=(), microphone=(), geolocation=()');
  res.setHeader(
    'Content-Security-Policy',
    [
      "default-src 'self'",
      "img-src 'self' data: blob: https: http:",
      "style-src 'self' 'unsafe-inline'",
      "script-src 'self'",
      "connect-src 'self'",
      "font-src 'self' data:",
      "object-src 'none'",
      "base-uri 'self'",
      "form-action 'self'",
      "frame-ancestors 'none'"
    ].join('; ')
  );
  if (req.path.startsWith('/api/')) {
    res.setHeader('Cache-Control', 'no-store');
  }
  next();
});

app.use(express.json({ limit: '8mb' }));

/* ================= 认证 ================= */

const TOKEN_HEADER = 'authorization';
const LOGIN_WINDOW = 15 * 60 * 1000;
const LOGIN_BLOCK = 10 * 60 * 1000;
const LOGIN_MAX_FAILURES = 8;
const loginFailures = new Map();

const DUMMY_SALT = '6e61766875622d6c6f67696e2d64756d6d79';
const DUMMY_USER = {
  salt: DUMMY_SALT,
  password_hash: hashPassword('navhub-invalid-password', DUMMY_SALT)
};

function loginKey(req) {
  return req.ip || req.socket.remoteAddress || 'unknown';
}

function loginState(key) {
  const now = Date.now();
  const item = loginFailures.get(key);
  if (!item) return { blocked: false, retryAfter: 0 };
  if (item.blockedUntil && item.blockedUntil > now) {
    return { blocked: true, retryAfter: Math.ceil((item.blockedUntil - now) / 1000) };
  }
  if (now - item.firstAt > LOGIN_WINDOW) {
    loginFailures.delete(key);
    return { blocked: false, retryAfter: 0 };
  }
  return { blocked: false, retryAfter: 0 };
}

function recordLoginFailure(key) {
  const now = Date.now();
  let item = loginFailures.get(key);
  if (!item || now - item.firstAt > LOGIN_WINDOW) {
    item = { count: 0, firstAt: now, blockedUntil: 0 };
  }
  item.count += 1;
  if (item.count >= LOGIN_MAX_FAILURES) item.blockedUntil = now + LOGIN_BLOCK;
  loginFailures.set(key, item);
  if (loginFailures.size > 5000) {
    for (const [k, v] of loginFailures) {
      if (!v.blockedUntil || v.blockedUntil < now) loginFailures.delete(k);
    }
  }
}

function requireAuth(req, res, next) {
  const header = req.headers[TOKEN_HEADER] || '';
  const token = header.startsWith('Bearer ') ? header.slice(7) : '';
  const payload = verifyToken(token);
  if (!payload) return res.status(401).json({ error: '未登录或登录已过期' });
  req.user = payload;
  next();
}

/* ================= 访问密码保护（整站门禁） ================= */

const ACCESS_USER = '__access__';
const ACCESS_COOKIE = 'navhub_access';
const ACCESS_TTL = 3 * 24 * 3600; // 秒
const ACCESS_MAX_FAILURES = 5;
const ACCESS_BLOCK = 60 * 1000;
const accessFailures = new Map();

function accessRecord() {
  try {
    const raw = getSetting('accessPassword', '');
    if (!raw) return null;
    const record = JSON.parse(raw);
    return record && record.salt && record.hash ? record : null;
  } catch {
    return null;
  }
}

function setAccessPassword(password) {
  const value = String(password ?? '');
  if (!value) {
    db.prepare('DELETE FROM settings WHERE key = ?').run('accessPassword');
    return;
  }
  const salt = crypto.randomBytes(16).toString('hex');
  setSetting('accessPassword', JSON.stringify({ salt, hash: hashPassword(value, salt) }));
}

function cookiesOf(req) {
  const out = {};
  for (const part of String(req.headers.cookie || '').split(';')) {
    const index = part.indexOf('=');
    if (index > 0) {
      const name = part.slice(0, index).trim();
      try {
        out[name] = decodeURIComponent(part.slice(index + 1).trim());
      } catch {
        out[name] = part.slice(index + 1).trim();
      }
    }
  }
  return out;
}

function accessAuthed(req) {
  if (!accessRecord()) return true;
  const payload = verifyToken(cookiesOf(req)[ACCESS_COOKIE]);
  return !!(payload && payload.username === ACCESS_USER);
}

function requireAccess(req, res, next) {
  if (accessAuthed(req)) return next();
  return res.status(401).json({ error: '需要访问密码', code: 'ACCESS_REQUIRED' });
}

app.get('/api/access/status', (req, res) => {
  res.json({ required: !!accessRecord(), authed: accessAuthed(req) });
});

app.post('/api/access/login', (req, res) => {
  const record = accessRecord();
  if (!record) return res.json({ ok: true });

  const key = loginKey(req);
  const now = Date.now();
  const item = accessFailures.get(key);
  if (item && item.blockedUntil > now) {
    return res
      .status(429)
      .json({ error: `尝试次数过多，请 ${Math.ceil((item.blockedUntil - now) / 1000)} 秒后再试` });
  }

  const password = String((req.body || {}).password || '');
  const valid = verifyPassword(password, { salt: record.salt, password_hash: record.hash });
  if (!valid) {
    const fresh = item && now - item.firstAt <= 5 * 60 * 1000;
    const next = {
      count: (fresh ? item.count : 0) + 1,
      firstAt: fresh ? item.firstAt : now,
      blockedUntil: 0
    };
    if (next.count >= ACCESS_MAX_FAILURES) next.blockedUntil = now + ACCESS_BLOCK;
    accessFailures.set(key, next);
    return res.status(401).json({ error: '访问密码不正确' });
  }

  accessFailures.delete(key);
  const token = createToken(0, ACCESS_USER);
  const secure = req.secure ? '; Secure' : '';
  res.setHeader(
    'Set-Cookie',
    `${ACCESS_COOKIE}=${encodeURIComponent(token)}; Path=/; HttpOnly; SameSite=Lax; Max-Age=${ACCESS_TTL}${secure}`
  );
  res.json({ ok: true });
});

app.post('/api/access/logout', (req, res) => {
  res.setHeader('Set-Cookie', `${ACCESS_COOKIE}=; Path=/; HttpOnly; SameSite=Lax; Max-Age=0`);
  res.json({ ok: true });
});

/* ================= 公开接口 ================= */

app.get('/api/health', (req, res) => {
  res.json({
    status: 'ok',
    name: 'navhub',
    version: pkg.version,
    uptime: Math.round(process.uptime())
  });
});

// 导航页一次性拉取全部展示数据
app.get('/api/public/data', requireAccess, (req, res) => {
  const categories = db.prepare('SELECT id, name, sort FROM categories ORDER BY sort, id').all();
  const sites = db.prepare(
    'SELECT id, category_id, name, url, url_http, url_https, lan_url, icon, description, sort FROM sites ORDER BY sort, id'
  ).all();
  const searchEngines = db.prepare(
    'SELECT id, name, url FROM search_engines WHERE enabled = 1 ORDER BY sort, id'
  ).all();
  res.json({
    settings: {
      title: getSetting('title', 'NavHub 导航'),
      footer: getSetting('footer', ''),
      background: getSetting('background', ''),
      backgroundBlur: getSetting('backgroundBlur', '0') === '1',
      accent: getSetting('accent', '#38bdf8'),
      weatherCity: getSetting('weatherCity', ''),
      weatherEnabled: getSetting('weatherEnabled', '1') === '1',
      diskEnabled: getSetting('diskEnabled', '1') === '1',
      systemBoard: getSetting('systemBoard', '1') === '1'
    },
    categories,
    sites,
    searchEngines,
    version: pkg.version,
    updatedAt: new Date().toISOString()
  });
});

// 首页系统状态板：CPU / 内存 / 磁盘 / 地址 / 容器数，缓存 3 秒避免频繁采样
let systemCache = { data: null, at: 0 };
app.get('/api/public/system', requireAccess, async (req, res) => {
  try {
    if (!systemCache.data || Date.now() - systemCache.at > 3000) {
      const containers = await getDockerSummary();
      systemCache = { data: await getSystemStatus({ containers }), at: Date.now() };
    }
    res.json(systemCache.data);
  } catch (err) {
    res.status(500).json({ error: '状态获取失败' });
  }
});

// 首页磁盘小组件：返回全部真实磁盘的容量使用情况，缓存 5 秒
let diskCache = { data: null, at: 0 };
app.get('/api/public/disks', requireAccess, (req, res) => {
  try {
    if (!diskCache.data || Date.now() - diskCache.at > 5000) {
      diskCache = { data: listDisks(), at: Date.now() };
    }
    res.json({ disks: diskCache.data, updatedAt: new Date(diskCache.at).toISOString() });
  } catch (err) {
    res.status(500).json({ error: '磁盘信息获取失败' });
  }
});

// 天气：由后端代理外部数据源，前端只请求同源接口（配合 CSP connect-src 'self'）。
// 支持 city 城市名，或 lat/lon 经纬度（供自定义 API / 外部调用使用）；经纬度查询可精确到区县。
app.get('/api/public/weather', requireAccess, async (req, res) => {
  const latRaw = req.query.lat;
  const lonRaw = req.query.lon;
  const hasLatLon =
    latRaw !== undefined && latRaw !== '' && lonRaw !== undefined && lonRaw !== '';
  const lat = hasLatLon ? Number(latRaw) : NaN;
  const lon = hasLatLon ? Number(lonRaw) : NaN;
  const coordsOk =
    Number.isFinite(lat) && Number.isFinite(lon) && Math.abs(lat) <= 90 && Math.abs(lon) <= 180;

  const city = req.query.city !== undefined
    ? text(req.query.city, { label: '天气城市', max: 30 })
    : getSetting('weatherCity', '');

  if (!coordsOk && !city) return badRequest(res, '请提供城市或经纬度');

  const source = normalizeProvider(req.query.source ?? getSetting('weatherApi', 'uapi')) || 'uapi';
  try {
    res.json(await getWeather({ city, lat: coordsOk ? lat : null, lon: coordsOk ? lon : null }, source, {
      custom: weatherCustomOptions()
    }));
  } catch (err) {
    res.status(502).json({ error: '天气获取失败：' + (err.message || '未知错误') });
  }
});

/* ================= 登录 ================= */

app.post('/api/admin/login', (req, res) => {
  const key = loginKey(req);
  const state = loginState(key);
  if (state.blocked) {
    res.setHeader('Retry-After', String(state.retryAfter));
    return res.status(429).json({ error: `尝试次数过多，请 ${Math.ceil(state.retryAfter / 60)} 分钟后再试` });
  }

  const { username, password } = req.body || {};
  const name = String(username || '').trim().slice(0, 64);
  const pass = String(password || '');
  const user = name ? db.prepare('SELECT * FROM users WHERE username = ?').get(name) : null;

  // 用户不存在时也执行一次 scrypt，让两种失败路径耗时接近。
  const valid = verifyPassword(pass, user || DUMMY_USER);
  if (!user || !valid) {
    recordLoginFailure(key);
    return res.status(401).json({ error: '用户名或密码错误' });
  }

  loginFailures.delete(key);
  res.json({
    token: createToken(user.id, user.username),
    username: user.username,
    usingDefaultPassword: verifyPassword('admin123', user)
  });
});

app.get('/api/admin/me', requireAuth, (req, res) => {
  const user = db.prepare('SELECT username FROM users WHERE id = ?').get(req.user.uid);
  if (!user) return res.status(401).json({ error: '用户不存在' });
  res.json({ username: user.username });
});

app.put('/api/admin/username', requireAuth, (req, res) => {
  const user = db.prepare('SELECT * FROM users WHERE id = ?').get(req.user.uid);
  if (!user) return res.status(401).json({ error: '用户不存在' });

  const name = String((req.body || {}).username ?? '').trim();
  if (!name) return badRequest(res, '用户名不能为空');
  if (name.length < 2 || name.length > 32) {
    return badRequest(res, '用户名长度需为 2–32 个字符');
  }
  if (!/^[A-Za-z0-9_\u4e00-\u9fff.-]+$/u.test(name)) {
    return badRequest(res, '用户名只能包含中文、字母、数字、下划线、点或短横线');
  }
  if (name === user.username) {
    return res.json({ ok: true, username: user.username, token: createToken(user.id, user.username) });
  }
  const taken = db.prepare('SELECT id FROM users WHERE username = ? AND id != ?').get(name, user.id);
  if (taken) return res.status(409).json({ error: '用户名已被占用' });

  db.prepare('UPDATE users SET username = ? WHERE id = ?').run(name, user.id);
  res.json({ ok: true, username: name, token: createToken(user.id, name) });
});

app.put('/api/admin/password', requireAuth, (req, res) => {
  const { oldPassword, newPassword } = req.body || {};
  const user = db.prepare('SELECT * FROM users WHERE id = ?').get(req.user.uid);
  if (!user) return res.status(401).json({ error: '用户不存在' });
  if (!verifyPassword(String(oldPassword || ''), user)) {
    throw new HttpError(400, '原密码不正确');
  }
  if (!newPassword || String(newPassword).length < 6) {
    throw new HttpError(400, '新密码长度至少 6 位');
  }
  if (String(newPassword).length > 128) {
    throw new HttpError(400, '新密码不能超过 128 位');
  }
  const salt = crypto.randomBytes(16).toString('hex');
  db.prepare('UPDATE users SET password_hash = ?, salt = ? WHERE id = ?')
    .run(hashPassword(String(newPassword), salt), salt, user.id);
  res.json({ ok: true });
});

/* ================= 分类管理 ================= */

app.get('/api/admin/categories', requireAuth, (req, res) => {
  const rows = db.prepare(`
    SELECT c.*, (SELECT COUNT(*) FROM sites s WHERE s.category_id = c.id) AS site_count
    FROM categories c ORDER BY c.sort, c.id
  `).all();
  res.json(rows);
});

app.post('/api/admin/categories', requireAuth, (req, res) => {
  const name = text((req.body || {}).name, { label: '分类名称', max: 20, required: true });
  const max = db.prepare('SELECT COALESCE(MAX(sort), -1) AS m FROM categories').get().m;
  const { lastInsertRowid } = db.prepare('INSERT INTO categories (name, sort) VALUES (?, ?)').run(name, max + 1);
  res.json({ id: Number(lastInsertRowid), name, sort: max + 1 });
});

app.put('/api/admin/categories/:id', requireAuth, (req, res) => {
  const id = Number(req.params.id);
  const row = db.prepare('SELECT * FROM categories WHERE id = ?').get(id);
  if (!row) return res.status(404).json({ error: '分类不存在' });
  const name = text((req.body || {}).name ?? row.name, {
    label: '分类名称',
    max: 20,
    required: true
  });
  db.prepare('UPDATE categories SET name = ? WHERE id = ?').run(name, id);
  res.json({ ok: true });
});

app.delete('/api/admin/categories/:id', requireAuth, (req, res) => {
  const id = Number(req.params.id);
  const row = db.prepare('SELECT * FROM categories WHERE id = ?').get(id);
  if (!row) return res.status(404).json({ error: '分类不存在' });
  transaction(() => {
    db.prepare('DELETE FROM sites WHERE category_id = ?').run(id); // 级联删除网站
    db.prepare('DELETE FROM categories WHERE id = ?').run(id);
  });
  res.json({ ok: true });
});

// 按钮 / 拖拽排序：{ ids: [id1, id2, ...] } 按顺序写入 sort
app.post('/api/admin/categories/reorder', requireAuth, (req, res) => {
  const ids = reorderList((req.body || {}).ids, { label: '分类排序数据' });
  const stmt = db.prepare('UPDATE categories SET sort = ? WHERE id = ?');
  transaction(() => ids.forEach((id, i) => stmt.run(i, id)));
  res.json({ ok: true });
});

/* ================= 网站管理 ================= */

app.get('/api/admin/sites', requireAuth, (req, res) => {
  const rows = db.prepare(`
    SELECT s.*, c.name AS category_name,
           st.ok, st.code, st.latency_ms, st.error, st.checked_at
    FROM sites s
    LEFT JOIN categories c ON c.id = s.category_id
    LEFT JOIN site_status st ON st.site_id = s.id
    ORDER BY s.sort, s.id
  `).all();
  res.json(rows);
});

app.post('/api/admin/sites', requireAuth, (req, res) => {
  const body = req.body || {};
  const name = text(body.name, { label: '网站名称', max: 40, required: true });
  const urls = resolveSiteUrls(body);
  const lan = lanUrl(body.lan_url);
  const icon = iconValue(body.icon);
  const description = text(body.description, { label: '描述', max: 120 });
  const categoryId = Number(body.category_id);
  const cat = db.prepare('SELECT id FROM categories WHERE id = ?').get(categoryId);
  if (!cat) return badRequest(res, '所属分类不存在');
  const max = db
    .prepare('SELECT COALESCE(MAX(sort), -1) AS m FROM sites WHERE category_id = ?')
    .get(categoryId).m;
  const { lastInsertRowid } = db.prepare(
    'INSERT INTO sites (category_id, name, url, url_http, url_https, lan_url, icon, description, sort) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)'
  ).run(categoryId, name, urls.url, urls.urlHttp, urls.urlHttps, lan, icon, description, max + 1);
  res.json({ id: Number(lastInsertRowid) });
});

app.put('/api/admin/sites/:id', requireAuth, (req, res) => {
  const id = Number(req.params.id);
  const row = db.prepare('SELECT * FROM sites WHERE id = ?').get(id);
  if (!row) return res.status(404).json({ error: '网站不存在' });
  const body = req.body || {};
  const categoryId = body.category_id !== undefined ? Number(body.category_id) : row.category_id;
  if (!db.prepare('SELECT id FROM categories WHERE id = ?').get(categoryId)) {
    return badRequest(res, '所属分类不存在');
  }
  const name = text(body.name ?? row.name, { label: '网站名称', max: 40, required: true });
  const urls = resolveSiteUrls(body, row);
  const lan = lanUrl(body.lan_url ?? row.lan_url);
  const icon = iconValue(body.icon ?? row.icon);
  const description = text(body.description ?? row.description, { label: '描述', max: 120 });
  db.prepare(
    'UPDATE sites SET category_id = ?, name = ?, url = ?, url_http = ?, url_https = ?, lan_url = ?, icon = ?, description = ? WHERE id = ?'
  ).run(categoryId, name, urls.url, urls.urlHttp, urls.urlHttps, lan, icon, description, id);
  res.json({ ok: true });
});

app.delete('/api/admin/sites/:id', requireAuth, (req, res) => {
  const id = Number(req.params.id);
  const row = db.prepare('SELECT * FROM sites WHERE id = ?').get(id);
  if (!row) return res.status(404).json({ error: '网站不存在' });
  db.prepare('DELETE FROM sites WHERE id = ?').run(id);
  res.json({ ok: true });
});

app.post('/api/admin/sites/reorder', requireAuth, (req, res) => {
  const body = req.body || {};
  const categoryId = Number(body.category_id);
  if (!db.prepare('SELECT id FROM categories WHERE id = ?').get(categoryId)) {
    return badRequest(res, '所属分类不存在');
  }
  const ids = reorderList(body.ids, { label: '网站排序数据' });
  const stmt = db.prepare('UPDATE sites SET sort = ? WHERE id = ? AND category_id = ?');
  transaction(() => ids.forEach((id, i) => stmt.run(i, id, categoryId)));
  res.json({ ok: true });
});

/* ================= 搜索引擎管理 ================= */

app.get('/api/admin/search-engines', requireAuth, (req, res) => {
  res.json(db.prepare('SELECT * FROM search_engines ORDER BY sort, id').all());
});

app.post('/api/admin/search-engines', requireAuth, (req, res) => {
  const body = req.body || {};
  const name = text(body.name, { label: '引擎名称', max: 20, required: true });
  const url = httpUrl(body.url, { label: '搜索地址', placeholder: true });
  if (!url.includes('{query}')) return badRequest(res, '搜索引擎地址必须包含 {query} 占位符');
  const max = db.prepare('SELECT COALESCE(MAX(sort), -1) AS m FROM search_engines').get().m;
  const { lastInsertRowid } = db.prepare(
    'INSERT INTO search_engines (name, url, sort, enabled) VALUES (?, ?, ?, 1)'
  ).run(name, url, max + 1);
  res.json({ id: Number(lastInsertRowid) });
});

app.put('/api/admin/search-engines/:id', requireAuth, (req, res) => {
  const id = Number(req.params.id);
  const row = db.prepare('SELECT * FROM search_engines WHERE id = ?').get(id);
  if (!row) return res.status(404).json({ error: '搜索引擎不存在' });
  const body = req.body || {};
  const name = text(body.name ?? row.name, { label: '引擎名称', max: 20, required: true });
  const url = httpUrl(body.url ?? row.url, { label: '搜索地址', placeholder: true });
  if (!url.includes('{query}')) return badRequest(res, '搜索引擎地址必须包含 {query} 占位符');
  const enabled = body.enabled === undefined ? row.enabled : body.enabled ? 1 : 0;
  db.prepare('UPDATE search_engines SET name = ?, url = ?, enabled = ? WHERE id = ?')
    .run(name, url, enabled, id);
  res.json({ ok: true });
});

app.delete('/api/admin/search-engines/:id', requireAuth, (req, res) => {
  const id = Number(req.params.id);
  if (!db.prepare('SELECT id FROM search_engines WHERE id = ?').get(id)) {
    return res.status(404).json({ error: '搜索引擎不存在' });
  }
  db.prepare('DELETE FROM search_engines WHERE id = ?').run(id);
  res.json({ ok: true });
});

/* ================= 系统设置 ================= */

// 访问密码单独存放（存的是加盐哈希，不放在 SETTINGS_KEYS 里）
const SETTINGS_KEYS = [
  'title',
  'footer',
  'background',
  'backgroundBlur',
  'accent',
  'weatherCity',
  'weatherApi',
  'weatherEnabled',
  'weatherCustomUrl',
  'weatherCustomKey',
  'systemBoard',
  'diskEnabled',
  'ipv6Enabled'
];

app.get('/api/admin/settings', requireAuth, (req, res) => {
  const out = {};
  for (const key of SETTINGS_KEYS) out[key] = getSetting(key);
  out.accessPasswordSet = !!accessRecord();
  res.json(out);
});

app.put('/api/admin/settings', requireAuth, (req, res) => {
  const body = req.body || {};
  const updates = {};
  if (body.title !== undefined) updates.title = text(body.title, { label: '站点标题', max: 40 });
  if (body.footer !== undefined) updates.footer = text(body.footer, { label: '页脚文字', max: 160 });
  if (body.background !== undefined) {
    const raw = String(body.background || '').trim();
    updates.background = raw ? httpUrl(raw, { label: '背景图片地址', allowUpload: true }) : '';
  }
  if (body.backgroundBlur !== undefined) updates.backgroundBlur = body.backgroundBlur ? '1' : '0';
  if (body.accent !== undefined) updates.accent = normalizeAccent(body.accent);
  if (body.weatherCity !== undefined) {
    // 留空表示关闭首页天气组件
    updates.weatherCity = text(body.weatherCity, { label: '天气城市', max: 30 });
  }
  if (body.weatherApi !== undefined) {
    const source = normalizeProvider(body.weatherApi);
    if (!source) return badRequest(res, `天气数据源必须是 ${providerKeys().join(' / ')} 之一`);
    updates.weatherApi = source;
  }
  if (body.weatherEnabled !== undefined) updates.weatherEnabled = body.weatherEnabled ? '1' : '0';
  if (body.weatherCustomUrl !== undefined) {
    updates.weatherCustomUrl = customWeatherUrl(body.weatherCustomUrl);
  }
  if (body.weatherCustomKey !== undefined) {
    updates.weatherCustomKey = text(body.weatherCustomKey, { label: '自定义 API Key', max: 200 });
  }
  if (body.systemBoard !== undefined) updates.systemBoard = body.systemBoard ? '1' : '0';
  if (body.diskEnabled !== undefined) updates.diskEnabled = body.diskEnabled ? '1' : '0';
  if (body.ipv6Enabled !== undefined) updates.ipv6Enabled = body.ipv6Enabled ? '1' : '0';
  if (body.accessPassword !== undefined) {
    const raw = String(body.accessPassword ?? '');
    if (raw.length > 64) return badRequest(res, '访问密码不能超过 64 位');
    if (raw && raw.length < 4) return badRequest(res, '访问密码至少 4 位');
    setAccessPassword(raw);
  }
  for (const [key, value] of Object.entries(updates)) setSetting(key, value);
  res.json({ ok: true, accessPasswordSet: !!accessRecord() });
});

/* ================= 天气设置：测试数据源 ================= */

// 不传 source 时把全部数据源都测一遍，供后台「测试连接」展示可用性
app.post('/api/admin/weather/test', requireAuth, async (req, res) => {
  const body = req.body || {};
  const city = text(body.city ?? getSetting('weatherCity', ''), { label: '天气城市', max: 30 });
  const latRaw = body.lat;
  const lonRaw = body.lon;
  const hasLatLon = latRaw !== undefined && latRaw !== '' && lonRaw !== undefined && lonRaw !== '';
  const lat = hasLatLon ? Number(latRaw) : NaN;
  const lon = hasLatLon ? Number(lonRaw) : NaN;
  const coordsOk =
    Number.isFinite(lat) && Number.isFinite(lon) && Math.abs(lat) <= 90 && Math.abs(lon) <= 180;
  if (!city && !coordsOk) return badRequest(res, '请先填写城市');

  const savedCustom = weatherCustomOptions();
  const custom = {
    url: body.customUrl !== undefined ? customWeatherUrl(body.customUrl) : savedCustom.url,
    key: body.customKey !== undefined
      ? text(body.customKey, { label: '自定义 API Key', max: 200 })
      : savedCustom.key
  };
  const keys = body.source
    ? [normalizeProvider(body.source)].filter(Boolean)
    : providerKeys().filter((key) => key !== 'custom' || !!custom.url);
  if (!keys.length) return badRequest(res, '未知的数据源');

  const target = { city, lat: coordsOk ? lat : null, lon: coordsOk ? lon : null };
  const results = [];
  for (const key of keys) results.push(await testProvider(target, key, { custom }));
  res.json({ city, results });
});

/* ================= 上传（图标 / 背景图） ================= */

const MAX_UPLOAD = 3 * 1024 * 1024; // 3MB
const MIME_EXT = {
  'image/png': 'png',
  'image/jpeg': 'jpg',
  'image/gif': 'gif',
  'image/svg+xml': 'svg',
  'image/webp': 'webp',
  'image/x-icon': 'ico',
  'image/vnd.microsoft.icon': 'ico'
};
const ALLOWED_EXT = new Set(Object.values(MIME_EXT));

app.post('/api/admin/upload', requireAuth, (req, res) => {
  const { mime, data, filename } = req.body || {};
  if (!data || typeof data !== 'string') return badRequest(res, '缺少图片数据');
  const base64 = data.includes(',') ? data.slice(data.indexOf(',') + 1) : data;
  let buffer;
  try {
    buffer = Buffer.from(base64, 'base64');
  } catch {
    return badRequest(res, '图片数据格式错误');
  }
  if (buffer.length === 0) return badRequest(res, '图片内容为空');
  if (buffer.length > MAX_UPLOAD) return badRequest(res, '图片不能超过 3MB');

  let ext = MIME_EXT[String(mime || '').toLowerCase()] || '';
  if (!ext && filename) {
    const candidate = path.extname(String(filename)).slice(1).toLowerCase();
    if (ALLOWED_EXT.has(candidate)) ext = candidate;
  }
  if (!ext) return badRequest(res, '仅支持 png / jpg / gif / svg / webp / ico 格式图片');

  const name = `${Date.now()}-${crypto.randomBytes(6).toString('hex')}.${ext}`;
  fs.writeFileSync(path.join(DATA_DIR, 'uploads', name), buffer);
  res.json({ url: `/uploads/${name}` });
});

/* ================= 监控 ================= */

app.get('/api/admin/monitor/status', requireAuth, (req, res) => {
  res.json(getStatuses());
});

app.post('/api/admin/monitor/check', requireAuth, async (req, res) => {
  try {
    await checkAllSites();
    // 返回与 /monitor/status 相同的结构，前端表格字段（id / checked_at）保持一致。
    res.json(getStatuses());
  } catch (err) {
    res.status(500).json({ error: '监控检测失败: ' + err.message });
  }
});

/* ================= 数据导出 / 导入 ================= */

app.get('/api/admin/export', requireAuth, (req, res) => {
  const dump = {
    app: 'navhub',
    version: 1,
    exported_at: new Date().toISOString(),
    settings: db.prepare('SELECT * FROM settings WHERE key != ?').all('secret'),
    categories: db.prepare('SELECT * FROM categories ORDER BY sort, id').all(),
    sites: db.prepare('SELECT * FROM sites ORDER BY sort, id').all(),
    search_engines: db.prepare('SELECT * FROM search_engines ORDER BY sort, id').all()
  };
  res.setHeader('Content-Disposition', 'attachment; filename="navhub-backup.json"');
  res.json(dump);
});

app.post('/api/admin/import', requireAuth, (req, res) => {
  const dump = req.body || {};
  if (!Array.isArray(dump.categories) || !Array.isArray(dump.sites) || !Array.isArray(dump.search_engines)) {
    return badRequest(res, '备份文件格式不正确，需要包含 categories / sites / search_engines');
  }
  if (dump.categories.length > 500 || dump.sites.length > 5000 || dump.search_engines.length > 100) {
    return badRequest(res, '备份数据量超出限制');
  }

  const categories = dump.categories.map((cat) => ({
    id: Number(cat.id),
    name: text(cat.name, { label: '分类名称', max: 20, required: true })
  }));
  const catIds = new Set(categories.map((c) => c.id));
  if (catIds.size !== categories.length || [...catIds].some((id) => !Number.isInteger(id) || id <= 0)) {
    return badRequest(res, '备份中的分类 ID 不合法');
  }

  const sites = dump.sites.map((site) => {
    const categoryId = Number(site.category_id);
    if (!catIds.has(categoryId)) throw new HttpError(400, '备份中存在无效的网站分类');
    const urls = resolveSiteUrls(site);
    return {
      category_id: categoryId,
      name: text(site.name, { label: '网站名称', max: 40, required: true }),
      url: urls.url,
      url_http: urls.urlHttp,
      url_https: urls.urlHttps,
      lan_url: lanUrl(site.lan_url),
      icon: iconValue(site.icon),
      description: text(site.description, { label: '描述', max: 120 })
    };
  });

  const engines = dump.search_engines.map((engine) => {
    const url = httpUrl(engine.url, { label: '搜索地址', placeholder: true });
    if (!url.includes('{query}')) throw new HttpError(400, '搜索引擎地址必须包含 {query} 占位符');
    return {
      name: text(engine.name, { label: '引擎名称', max: 20, required: true }),
      url,
      enabled: engine.enabled === 0 || engine.enabled === false ? 0 : 1
    };
  });

  const importedSettings = new Set(
    Array.isArray(dump.settings)
      ? dump.settings
          .filter((item) => item && SETTINGS_KEYS.includes(item.key))
          .map((item) => item.key)
      : []
  );
  if (importedSettings.has('accent')) {
    normalizeAccent(dump.settings.find((item) => item.key === 'accent').value);
  }

  const result = transaction(() => {
    db.exec('DELETE FROM site_status; DELETE FROM sites; DELETE FROM categories; DELETE FROM search_engines;');
    const insertCat = db.prepare('INSERT INTO categories (id, name, sort) VALUES (?, ?, ?)');
    categories.forEach((cat, i) => insertCat.run(cat.id, cat.name, i));

    const insertSite = db.prepare(
      'INSERT INTO sites (category_id, name, url, url_http, url_https, lan_url, icon, description, sort) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)'
    );
    const sortByCat = new Map();
    for (const site of sites) {
      const sort = sortByCat.get(site.category_id) || 0;
      insertSite.run(
        site.category_id, site.name, site.url, site.url_http, site.url_https, site.lan_url,
        site.icon, site.description, sort
      );
      sortByCat.set(site.category_id, sort + 1);
    }

    const insertEngine = db.prepare(
      'INSERT INTO search_engines (name, url, sort, enabled) VALUES (?, ?, ?, ?)'
    );
    engines.forEach((engine, i) => insertEngine.run(engine.name, engine.url, i, engine.enabled));

    if (Array.isArray(dump.settings)) {
      for (const item of dump.settings) {
        if (!item || !importedSettings.has(item.key)) continue;
        if (item.key === 'backgroundBlur') {
          setSetting('backgroundBlur', item.value === '1' || item.value === 1 || item.value === true ? '1' : '0');
        } else if (item.key === 'accent') {
          setSetting('accent', normalizeAccent(item.value));
        } else if (item.key === 'background') {
          const raw = String(item.value || '').trim();
          setSetting('background', raw ? httpUrl(raw, { label: '背景图片地址', allowUpload: true }) : '');
        } else if (item.key === 'title') {
          setSetting('title', text(item.value, { label: '站点标题', max: 40 }));
        } else if (item.key === 'footer') {
          setSetting('footer', text(item.value, { label: '页脚文字', max: 160 }));
        } else if (item.key === 'weatherCity') {
          setSetting('weatherCity', text(item.value, { label: '天气城市', max: 30 }));
        } else if (item.key === 'weatherApi') {
          const source = normalizeProvider(item.value);
          if (source) setSetting('weatherApi', source);
        } else if (item.key === 'weatherEnabled') {
          setSetting('weatherEnabled', item.value === '1' || item.value === 1 || item.value === true ? '1' : '0');
        } else if (item.key === 'weatherCustomUrl') {
          setSetting('weatherCustomUrl', customWeatherUrl(item.value));
        } else if (item.key === 'weatherCustomKey') {
          setSetting('weatherCustomKey', text(item.value, { label: '自定义 API Key', max: 200 }));
        } else if (item.key === 'systemBoard') {
          setSetting('systemBoard', item.value === '1' || item.value === 1 || item.value === true ? '1' : '0');
        } else if (item.key === 'diskEnabled') {
          setSetting('diskEnabled', item.value === '1' || item.value === 1 || item.value === true ? '1' : '0');
        } else if (item.key === 'ipv6Enabled') {
          setSetting('ipv6Enabled', item.value === '1' || item.value === 1 || item.value === true ? '1' : '0');
        }
      }
    }

    return { categories: categories.length, sites: sites.length, engines: engines.length };
  });

  res.json({ ok: true, ...result });
});

/* ================= 浏览器收藏夹导入（Edge / Chrome 导出的 HTML） ================= */

function faviconOf(url) {
  try {
    return `${new URL(url).origin}/favicon.ico`;
  } catch {
    return '';
  }
}

// 收藏夹里的名称可能很长，导入时截断到字段上限，而不是整条丢弃。
function clip(value, max) {
  return String(value ?? '').trim().slice(0, max);
}

// 合并导入：文件夹 → 分类，书签 → 网站。
// 同名分类直接复用；同一分类里地址相同的书签跳过，不覆盖已有数据。
app.post('/api/admin/import/bookmarks', requireAuth, (req, res) => {
  const body = req.body || {};
  const groups = body.categories;
  if (!Array.isArray(groups) || !groups.length) return badRequest(res, '没有可导入的收藏夹数据');
  if (groups.length > 500) return badRequest(res, '分类数量超出限制');

  const total = groups.reduce(
    (sum, group) => sum + (Array.isArray(group && group.sites) ? group.sites.length : 0),
    0
  );
  if (total > 5000) return badRequest(res, '网站数量超出限制');

  let invalid = 0;
  const prepared = groups.map((group) => {
    const name = text(clip(group && group.name, 20), { label: '分类名称', max: 20, required: true });
    const list = Array.isArray(group && group.sites) ? group.sites : [];
    const sites = [];
    for (const raw of list) {
      try {
        const urls = resolveSiteUrls(raw || {});
        const icon = iconValue(raw && raw.icon) || faviconOf(urls.url);
        sites.push({
          name: text(clip(raw && raw.name, 40), { label: '网站名称', max: 40, required: true }),
          url: urls.url,
          url_http: urls.urlHttp,
          url_https: urls.urlHttps,
          icon,
          description: text(clip(raw && raw.description, 120), { label: '描述', max: 120 })
        });
      } catch (err) {
        // 单条书签不合法时跳过，不让整个导入失败
        if (!(err instanceof HttpError)) throw err;
        invalid += 1;
      }
    }
    return { name, sites };
  });

  const result = transaction(() => {
    const findCat = db.prepare('SELECT id FROM categories WHERE name = ?');
    const maxCatSort = db.prepare('SELECT COALESCE(MAX(sort), -1) AS m FROM categories');
    const insertCat = db.prepare('INSERT INTO categories (name, sort) VALUES (?, ?)');
    const maxSiteSort = db.prepare('SELECT COALESCE(MAX(sort), -1) AS m FROM sites WHERE category_id = ?');
    const existsSite = db.prepare('SELECT 1 AS ok FROM sites WHERE category_id = ? AND url = ?');
    const insertSite = db.prepare(
      'INSERT INTO sites (category_id, name, url, url_http, url_https, icon, description, sort) VALUES (?, ?, ?, ?, ?, ?, ?, ?)'
    );

    let createdCategories = 0;
    let imported = 0;
    let skipped = 0;

    for (const group of prepared) {
      let categoryId;
      const existing = findCat.get(group.name);
      if (existing) {
        categoryId = existing.id;
      } else {
        categoryId = Number(insertCat.run(group.name, maxCatSort.get().m + 1).lastInsertRowid);
        createdCategories += 1;
      }
      let sort = maxSiteSort.get(categoryId).m + 1;
      for (const site of group.sites) {
        if (existsSite.get(categoryId, site.url)) {
          skipped += 1;
          continue;
        }
        insertSite.run(
          categoryId, site.name, site.url, site.url_http, site.url_https,
          site.icon, site.description, sort++
        );
        imported += 1;
      }
    }

    return { categories: createdCategories, sites: imported, skipped, invalid };
  });

  res.json({ ok: true, ...result });
});

/* ================= 服务发现（Docker 容器 / 本机监听端口） ================= */

// 只读扫描，返回候选列表；Docker 或端口扫描不可用时降级并给出原因
app.get('/api/admin/discovery', requireAuth, async (req, res) => {
  try {
    const existingUrls = db
      .prepare('SELECT url, lan_url FROM sites')
      .all()
      .flatMap((site) => [site.url, site.lan_url])
      .filter(Boolean);
    res.json(await discover({ existingUrls }));
  } catch (err) {
    res.status(500).json({ error: '服务发现失败：' + (err.message || '未知错误') });
  }
});

// 把选中的候选写成导航卡片（默认放进「服务发现」分类）
app.post('/api/admin/discovery/apply', requireAuth, (req, res) => {
  const body = req.body || {};
  const items = Array.isArray(body.items) ? body.items : [];
  if (!items.length) return badRequest(res, '没有选中任何服务');
  if (items.length > 200) return badRequest(res, '一次最多生成 200 个卡片');

  let categoryId = Number(body.category_id) || 0;
  if (categoryId) {
    if (!db.prepare('SELECT id FROM categories WHERE id = ?').get(categoryId)) {
      return badRequest(res, '所属分类不存在');
    }
  } else {
    const name = text(body.category_name || '服务发现', { label: '分类名称', max: 20 });
    const found = db.prepare('SELECT id FROM categories WHERE name = ?').get(name);
    if (found) {
      categoryId = found.id;
    } else {
      const max = db.prepare('SELECT COALESCE(MAX(sort), -1) AS m FROM categories').get().m;
      categoryId = Number(
        db.prepare('INSERT INTO categories (name, sort) VALUES (?, ?)').run(name, max + 1).lastInsertRowid
      );
    }
  }

  const existsStmt = db.prepare('SELECT 1 AS ok FROM sites WHERE url = ?');
  const insertSite = db.prepare(
    'INSERT INTO sites (category_id, name, url, url_http, url_https, lan_url, icon, description, sort) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)'
  );
  const errors = [];

  const result = transaction(() => {
    let sort = db.prepare('SELECT COALESCE(MAX(sort), -1) AS m FROM sites WHERE category_id = ?').get(categoryId).m + 1;
    let created = 0;
    let skipped = 0;
    for (const raw of items) {
      try {
        const name = text(raw && raw.name, { label: '网站名称', max: 40, required: true });
        const url = httpUrl(raw && raw.url, { label: '网站地址' });
        if (existsStmt.get(url)) {
          skipped += 1;
          continue;
        }
        const icon = iconValue(raw && raw.icon) || faviconOf(url);
        const description = text(raw && raw.description, { label: '描述', max: 120 });
        insertSite.run(
          categoryId,
          name,
          url,
          url.startsWith('http://') ? url : '',
          url.startsWith('https://') ? url : '',
          '',
          icon,
          description,
          sort++
        );
        created += 1;
      } catch (err) {
        if (!(err instanceof HttpError)) throw err;
        skipped += 1;
        if (errors.length < 5) errors.push(err.message);
      }
    }
    return { created, skipped };
  });

  res.json({ ok: true, category_id: categoryId, ...result, errors });
});

/* ================= 静态资源 ================= */

// 上传的图片：限制内容类型并加 CSP sandbox，避免上传的 SVG 被当作同源页面执行脚本
app.use(
  '/uploads',
  express.static(path.join(DATA_DIR, 'uploads'), {
    maxAge: '7d',
    immutable: true,
    setHeaders(res) {
      res.setHeader('X-Content-Type-Options', 'nosniff');
      res.setHeader('Content-Security-Policy', "default-src 'none'; style-src 'unsafe-inline'; sandbox");
    }
  })
);
app.use('/uploads', (req, res) => {
  res.status(404).end();
});

// 前端构建产物
const DIST_DIR = path.join(__dirname, '..', 'web', 'dist');
if (fs.existsSync(DIST_DIR)) {
  app.use(
    express.static(DIST_DIR, {
      index: false,
      maxAge: '1h',
      setHeaders(res, filePath) {
        if (filePath.includes(`${path.sep}assets${path.sep}`)) {
          res.setHeader('Cache-Control', 'public, max-age=31536000, immutable');
        } else if (filePath.endsWith('index.html')) {
          res.setHeader('Cache-Control', 'no-cache');
        }
      }
    })
  );
  app.use('/api', (req, res) => {
    res.status(404).json({ error: '接口不存在' });
  });
  app.get('*', (req, res) => {
    res.sendFile(path.join(DIST_DIR, 'index.html'));
  });
} else {
  app.use('/api', (req, res) => {
    res.status(404).json({ error: '接口不存在' });
  });
  app.get('/', (req, res) => {
    res
      .status(503)
      .send('前端尚未构建。开发模式请运行 web 目录的 npm run dev，生产部署请先执行 npm run build。');
  });
}

/* ================= 错误处理与启动 ================= */

// eslint-disable-next-line no-unused-vars
app.use((err, req, res, next) => {
  if (err instanceof HttpError) {
    return res.status(err.status).json({ error: err.message });
  }
  if (err && err.type === 'entity.too.large') {
    return res.status(413).json({ error: '请求内容过大' });
  }
  console.error('[navhub]', err);
  if (res.headersSent) return next(err);
  res.status(500).json({ error: '服务器内部错误' });
});

function start() {
  const PORT = Number(process.env.PORT) || 3456;
  // 安全默认：仅监听 IPv4（0.0.0.0），默认不监听公网 IPv6。
  // 确需 IPv6 时，由用户在后台「系统设置 → 基本设置」主动开启「允许 IPv6 访问」（ipv6Enabled=1），
  // 或显式设置环境变量 HOST=::；修改后需重启应用生效。
  const envHost = String(process.env.HOST || '').trim();
  const ipv6Enabled = getSetting('ipv6Enabled', '0') === '1';
  const HOST = envHost || (ipv6Enabled ? '::' : '0.0.0.0');
  if (HOST === '::' || HOST.includes(':')) {
    console.warn(`[navhub] 警告：已开启 IPv6 监听（${HOST}），服务可能暴露到公网，请确认防火墙/路由器已限制外部访问`);
  }
  const server = app.listen(PORT, HOST, () => {
    const shown = HOST === '::' || HOST === '0.0.0.0' ? 'localhost' : HOST;
    const stack = HOST === '::' ? '（IPv4 / IPv6 双栈）' : '';
    console.log(`[navhub] 导航面板已启动: http://${shown}:${PORT}${stack}`);
    console.log(`[navhub] 数据目录: ${DATA_DIR}`);
  });

  let closing = false;
  function shutdown(signal) {
    if (closing) return;
    closing = true;
    console.log(`[navhub] 收到 ${signal}，正在停止…`);
    server.close(() => {
      try {
        db.close();
      } catch {
        /* ignore */
      }
      process.exit(0);
    });
    setTimeout(() => process.exit(1), 8000).unref();
  }
  process.on('SIGTERM', () => shutdown('SIGTERM'));
  process.on('SIGINT', () => shutdown('SIGINT'));

  return server;
}

if (require.main === module) start();

module.exports = { app, start };
