/**
 * NavHub 数据库层
 * 使用 Node.js 内置 node:sqlite，无需安装任何外部数据库。
 * 数据文件保存在 DATA_DIR（默认 ./data）下，Docker 部署时挂载卷即可持久化。
 */
const { DatabaseSync } = require('node:sqlite');
const path = require('node:path');
const fs = require('node:fs');
const crypto = require('node:crypto');

const DATA_DIR = process.env.DATA_DIR
  ? path.resolve(process.env.DATA_DIR)
  : path.join(__dirname, '..', 'data');

fs.mkdirSync(DATA_DIR, { recursive: true });
fs.mkdirSync(path.join(DATA_DIR, 'uploads'), { recursive: true });

const db = new DatabaseSync(path.join(DATA_DIR, 'navhub.db'));
db.exec('PRAGMA journal_mode = WAL;');
db.exec('PRAGMA foreign_keys = ON;');

db.exec(`
CREATE TABLE IF NOT EXISTS settings (
  key   TEXT PRIMARY KEY,
  value TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS users (
  id            INTEGER PRIMARY KEY AUTOINCREMENT,
  username      TEXT NOT NULL UNIQUE,
  password_hash TEXT NOT NULL,
  salt          TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS categories (
  id         INTEGER PRIMARY KEY AUTOINCREMENT,
  name       TEXT NOT NULL,
  sort       INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL DEFAULT (datetime('now', 'localtime'))
);

CREATE TABLE IF NOT EXISTS sites (
  id          INTEGER PRIMARY KEY AUTOINCREMENT,
  category_id INTEGER NOT NULL REFERENCES categories(id) ON DELETE CASCADE,
  name        TEXT NOT NULL,
  url         TEXT NOT NULL,
  url_http    TEXT NOT NULL DEFAULT '',
  url_https   TEXT NOT NULL DEFAULT '',
  lan_url     TEXT NOT NULL DEFAULT '',
  icon        TEXT NOT NULL DEFAULT '',
  description TEXT NOT NULL DEFAULT '',
  sort        INTEGER NOT NULL DEFAULT 0,
  created_at  TEXT NOT NULL DEFAULT (datetime('now', 'localtime'))
);

CREATE TABLE IF NOT EXISTS search_engines (
  id      INTEGER PRIMARY KEY AUTOINCREMENT,
  name    TEXT NOT NULL,
  url     TEXT NOT NULL,
  sort    INTEGER NOT NULL DEFAULT 0,
  enabled INTEGER NOT NULL DEFAULT 1
);

CREATE TABLE IF NOT EXISTS site_status (
  site_id    INTEGER PRIMARY KEY REFERENCES sites(id) ON DELETE CASCADE,
  ok         INTEGER NOT NULL DEFAULT 0,
  code       INTEGER NOT NULL DEFAULT 0,
  latency_ms INTEGER NOT NULL DEFAULT 0,
  error      TEXT NOT NULL DEFAULT '',
  checked_at TEXT NOT NULL DEFAULT ''
);
`);

/* ---------------- 旧库升级 ---------------- */

// 1.1.x 的 sites 只有 url 一列；1.2 起拆成 http / https 两份地址，url 保留为主地址。
function ensureColumn(table, column, ddl) {
  const columns = db.prepare(`PRAGMA table_info(${table})`).all();
  if (!columns.some((col) => col.name === column)) {
    db.exec(`ALTER TABLE ${table} ADD COLUMN ${column} ${ddl}`);
  }
}

ensureColumn('sites', 'url_http', "TEXT NOT NULL DEFAULT ''");
ensureColumn('sites', 'url_https', "TEXT NOT NULL DEFAULT ''");
// 内网地址（可选）：首页切到「内网」或自动判定为内网时优先使用
ensureColumn('sites', 'lan_url', "TEXT NOT NULL DEFAULT ''");

// 把旧数据按协议归位到两个新字段（只处理还没拆分的行）。
db.exec(`
  UPDATE sites SET url_http = url
   WHERE url_http = '' AND url_https = '' AND url LIKE 'http://%';
  UPDATE sites SET url_https = url
   WHERE url_http = '' AND url_https = '' AND url LIKE 'https://%';
  UPDATE sites SET url_https = url
   WHERE url_http = '' AND url_https = '' AND url NOT LIKE 'http://%' AND url NOT LIKE 'https://%' AND url != '';
`);

/* ---------------- 工具函数 ---------------- */

function getSetting(key, def = '') {
  const row = db.prepare('SELECT value FROM settings WHERE key = ?').get(key);
  return row ? row.value : def;
}

function setSetting(key, value) {
  db.prepare(
    'INSERT INTO settings (key, value) VALUES (?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value'
  ).run(key, String(value));
}

function hasSetting(key) {
  return !!db.prepare('SELECT 1 AS ok FROM settings WHERE key = ?').get(key);
}

function hashPassword(password, salt) {
  return crypto.scryptSync(password, salt, 64).toString('hex');
}

/* ---------------- 初始化种子数据 ---------------- */

function seed() {
  // 默认管理员账号
  const userCount = db.prepare('SELECT COUNT(*) AS n FROM users').get().n;
  if (userCount === 0) {
    const salt = crypto.randomBytes(16).toString('hex');
    const username = process.env.ADMIN_USER || 'admin';
    const password = process.env.ADMIN_PASS || 'admin123';
    db.prepare('INSERT INTO users (username, password_hash, salt) VALUES (?, ?, ?)')
      .run(username, hashPassword(password, salt), salt);
    console.log(`[navhub] 已创建默认管理员账号: ${username}（请尽快在后台修改密码）`);
  }

  // 基础设置
  if (db.prepare('SELECT COUNT(*) AS n FROM settings').get().n === 0) {
    setSetting('title', 'NavHub 导航');
    setSetting('footer', 'Powered by NavHub · 简单好用的导航面板');
    setSetting('background', '');
    setSetting('backgroundBlur', '0');
    setSetting('accent', '#38bdf8');
    setSetting('weatherCity', '北京');
    setSetting('weatherApi', 'uapi');
    setSetting('weatherEnabled', '1');
    setSetting('weatherCustomUrl', '');
    setSetting('weatherCustomKey', '');
    setSetting('systemBoard', '1');
    setSetting('diskEnabled', '1');
    setSetting('ipv6Enabled', '0');
    setSetting('secret', crypto.randomBytes(32).toString('hex'));
  } else {
    if (!getSetting('secret')) setSetting('secret', crypto.randomBytes(32).toString('hex'));
    if (!getSetting('accent')) setSetting('accent', '#38bdf8');
    // 天气城市：只在键不存在时补默认值，留空表示关闭天气组件。
    if (!hasSetting('weatherCity')) setSetting('weatherCity', '北京');
    // 天气数据源：默认 UAPI（国内城市名解析更准），可在后台「小组件」里切换。
    if (!hasSetting('weatherApi')) setSetting('weatherApi', 'uapi');
    // 首页各小组件默认开启
    if (!hasSetting('weatherEnabled')) setSetting('weatherEnabled', '1');
    if (!hasSetting('weatherCustomUrl')) setSetting('weatherCustomUrl', '');
    if (!hasSetting('weatherCustomKey')) setSetting('weatherCustomKey', '');
    if (!hasSetting('systemBoard')) setSetting('systemBoard', '1');
    if (!hasSetting('diskEnabled')) setSetting('diskEnabled', '1');
    // IPv6 监听默认关闭，仅监听 IPv4；用户可在后台主动开启
    if (!hasSetting('ipv6Enabled')) setSetting('ipv6Enabled', '0');
  }

  // 默认分类与网站
  const catCount = db.prepare('SELECT COUNT(*) AS n FROM categories').get().n;
  if (catCount === 0) {
    const insertCat = db.prepare('INSERT INTO categories (name, sort) VALUES (?, ?)');
    const insertSite = db.prepare(
      'INSERT INTO sites (category_id, name, url, url_http, url_https, icon, description, sort) VALUES (?, ?, ?, ?, ?, ?, ?, ?)'
    );
    // 直接使用站点自身的 favicon，避免依赖 Google 等国内不一定可访问的第三方图标服务。
    const fav = (domain) => `https://${domain}/favicon.ico`;

    const seeds = [
      {
        name: '常用推荐',
        sites: [
          ['必应', 'https://www.bing.com', 'www.bing.com', '全球通用的搜索引擎'],
          ['哔哩哔哩', 'https://www.bilibili.com', 'www.bilibili.com', '国内视频弹幕网站'],
          ['知乎', 'https://www.zhihu.com', 'www.zhihu.com', '问答社区'],
          ['微博', 'https://weibo.com', 'weibo.com', '社交媒体平台'],
          ['淘宝', 'https://www.taobao.com', 'www.taobao.com', '网上购物'],
          ['京东', 'https://www.jd.com', 'www.jd.com', '网上购物']
        ]
      },
      {
        name: '开发编程',
        sites: [
          ['GitHub', 'https://github.com', 'github.com', '代码托管平台'],
          ['掘金', 'https://juejin.cn', 'juejin.cn', '开发者技术社区'],
          ['CSDN', 'https://www.csdn.net', 'www.csdn.net', '中文 IT 技术社区'],
          ['Stack Overflow', 'https://stackoverflow.com', 'stackoverflow.com', '程序员问答社区'],
          ['MDN', 'https://developer.mozilla.org/zh-CN/', 'developer.mozilla.org', 'Web 技术文档']
        ]
      },
      {
        name: '在线工具',
        sites: [
          ['100度搜', 'https://www.onlinedo.cn', 'www.onlinedo.cn', '在线工具合集'],
          ['TinyPNG', 'https://tinypng.com', 'tinypng.com', '图片压缩工具'],
          ['速站', 'https://www.toolnb.com', 'www.toolnb.com', '工具导航']
        ]
      },
      {
        name: 'NAS 与自媒体',
        sites: [
          ['V2EX', 'https://www.v2ex.com', 'www.v2ex.com', '创意工作者社区'],
          ['什么值得买', 'https://www.smzdm.com', 'www.smzdm.com', '消费决策平台'],
          ['豆瓣', 'https://www.douban.com', 'www.douban.com', '书影音社区']
        ]
      }
    ];

    let catSort = 0;
    for (const cat of seeds) {
      const { lastInsertRowid: catId } = insertCat.run(cat.name, catSort++);
      let siteSort = 0;
      for (const [name, url, domain, desc] of cat.sites) {
        // 种子站点全部是 https，http 地址留空。
        insertSite.run(catId, name, url, '', url, fav(domain), desc, siteSort++);
      }
    }
  }

  // 默认搜索引擎
  const engineCount = db.prepare('SELECT COUNT(*) AS n FROM search_engines').get().n;
  if (engineCount === 0) {
    const insertEngine = db.prepare('INSERT INTO search_engines (name, url, sort, enabled) VALUES (?, ?, ?, 1)');
    insertEngine.run('必应', 'https://www.bing.com/search?q={query}', 0);
    insertEngine.run('百度', 'https://www.baidu.com/s?wd={query}', 1);
    insertEngine.run('Google', 'https://www.google.com/search?q={query}', 2);
    insertEngine.run('DuckDuckGo', 'https://duckduckgo.com/?q={query}', 3);
  }
}

seed();

module.exports = { db, DATA_DIR, getSetting, setSetting, hasSetting, hashPassword };
