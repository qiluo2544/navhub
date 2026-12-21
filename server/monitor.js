/**
 * 网站可用性监控：使用 Node 内置 fetch 检测所有网站状态
 */
const { db } = require('./db');

const CHECK_TIMEOUT = 8000;
const CONCURRENCY = 6;

async function checkSite(site) {
  const start = Date.now();
  try {
    const parsed = new URL(site.url);
    if (!['http:', 'https:'].includes(parsed.protocol)) throw new Error('Unsupported protocol');
    const res = await fetch(parsed, {
      redirect: 'follow',
      signal: AbortSignal.timeout(CHECK_TIMEOUT),
      headers: { 'User-Agent': 'Mozilla/5.0 (compatible; NavHub/1.0)' }
    });
    // 只取响应头，主动取消响应体，避免监控时下载大文件。
    if (res.body) res.body.cancel().catch(() => {});
    return { ok: res.status < 400 ? 1 : 0, code: res.status, latency_ms: Date.now() - start, error: '' };
  } catch (err) {
    return {
      ok: 0,
      code: 0,
      latency_ms: Date.now() - start,
      error: (err && err.name) || 'Error'
    };
  }
}

async function checkAllSites() {
  const sites = db.prepare('SELECT * FROM sites ORDER BY sort, id').all();
  const upsert = db.prepare(`
    INSERT INTO site_status (site_id, ok, code, latency_ms, error, checked_at)
    VALUES (?, ?, ?, ?, ?, datetime('now', 'localtime'))
    ON CONFLICT(site_id) DO UPDATE SET
      ok = excluded.ok, code = excluded.code, latency_ms = excluded.latency_ms,
      error = excluded.error, checked_at = excluded.checked_at
  `);

  const results = [];
  let index = 0;
  async function worker() {
    while (index < sites.length) {
      const site = sites[index++];
      const r = await checkSite(site);
      upsert.run(site.id, r.ok, r.code, r.latency_ms, r.error);
      results.push({ site_id: site.id, name: site.name, url: site.url, ...r });
    }
  }
  await Promise.all(Array.from({ length: Math.min(CONCURRENCY, sites.length) }, worker));
  results.sort((a, b) => a.site_id - b.site_id);
  return results;
}

function getStatuses() {
  return db.prepare(`
    SELECT s.id, s.name, s.url, s.icon, s.category_id,
           COALESCE(st.ok, -1) AS ok, COALESCE(st.code, 0) AS code,
           COALESCE(st.latency_ms, 0) AS latency_ms,
           COALESCE(st.error, '') AS error, COALESCE(st.checked_at, '') AS checked_at
    FROM sites s LEFT JOIN site_status st ON st.site_id = s.id
    ORDER BY s.sort, s.id
  `).all();
}

module.exports = { checkSite, checkAllSites, getStatuses };
