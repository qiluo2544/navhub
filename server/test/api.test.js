const { test, before, after } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { once } = require('node:events');
const http = require('node:http');

const dataDir = fs.mkdtempSync(path.join(os.tmpdir(), 'navhub-test-'));
process.env.DATA_DIR = dataDir;
process.env.ADMIN_USER = 'tester';
process.env.ADMIN_PASS = 'test-password-123';

const { app } = require('../index');
const { db } = require('../db');
const weather = require('../weather');
const discovery = require('../discovery');

let server;
let base;
let token;

async function api(url, options = {}) {
  const headers = { 'Content-Type': 'application/json', ...(options.headers || {}) };
  if (token) headers.Authorization = `Bearer ${token}`;
  const res = await fetch(base + url, { ...options, headers });
  const data = await res.json().catch(() => null);
  return { res, data };
}

before(async () => {
  server = app.listen(0, '127.0.0.1');
  await once(server, 'listening');
  base = `http://127.0.0.1:${server.address().port}`;
});

after(async () => {
  await new Promise((resolve) => server.close(resolve));
  db.close();
  fs.rmSync(dataDir, { recursive: true, force: true });
});

test('健康检查与安全响应头', async () => {
  const res = await fetch(base + '/api/health');
  assert.equal(res.status, 200);
  assert.match(res.headers.get('content-security-policy'), /default-src 'self'/);
  assert.equal(res.headers.get('x-frame-options'), 'DENY');
  const data = await res.json();
  assert.equal(data.status, 'ok');
});

test('公开数据包含种子分类和站点', async () => {
  const { res, data } = await api('/api/public/data');
  assert.equal(res.status, 200);
  assert.ok(data.categories.length >= 4);
  assert.ok(data.sites.length >= 10);
  assert.ok(data.searchEngines.length >= 2);
  assert.match(data.settings.accent, /^#[0-9a-f]{6}$/);
  assert.equal(data.version, require('../package.json').version);
});

test('未登录不能访问后台接口', async () => {
  const { res } = await api('/api/admin/sites');
  assert.equal(res.status, 401);
});

test('错误密码不能登录', async () => {
  const { res } = await api('/api/admin/login', {
    method: 'POST',
    body: JSON.stringify({ username: 'tester', password: 'wrong-password' })
  });
  assert.equal(res.status, 401);
});

test('正确密码登录并获取 Token', async () => {
  const { res, data } = await api('/api/admin/login', {
    method: 'POST',
    body: JSON.stringify({ username: 'tester', password: 'test-password-123' })
  });
  assert.equal(res.status, 200);
  assert.ok(data.token);
  assert.equal(data.username, 'tester');
  assert.equal(data.usingDefaultPassword, false);
  token = data.token;
});

test('分类增删改与排序', async () => {
  const created = await api('/api/admin/categories', {
    method: 'POST',
    body: JSON.stringify({ name: '测试分类' })
  });
  assert.equal(created.res.status, 200);
  const id = created.data.id;

  const renamed = await api(`/api/admin/categories/${id}`, {
    method: 'PUT',
    body: JSON.stringify({ name: '测试分类-改名' })
  });
  assert.equal(renamed.res.status, 200);

  const list = await api('/api/admin/categories');
  const ids = list.data.map((item) => item.id);
  assert.ok(ids.includes(id));

  const moved = await api('/api/admin/categories/reorder', {
    method: 'POST',
    body: JSON.stringify({ ids: [id, ...ids.filter((item) => item !== id)] })
  });
  assert.equal(moved.res.status, 200);
});

test('网站创建时自动补全协议并拒绝危险协议', async () => {
  const categories = await api('/api/admin/categories');
  const categoryId = categories.data[0].id;

  const created = await api('/api/admin/sites', {
    method: 'POST',
    body: JSON.stringify({
      category_id: categoryId,
      name: '示例站点',
      url: 'example.com',
      description: '测试描述',
      icon: ''
    })
  });
  assert.equal(created.res.status, 200);

  const publicData = await api('/api/public/data');
  const site = publicData.data.sites.find((item) => item.name === '示例站点');
  assert.equal(site.url, 'https://example.com/');

  const bad = await api('/api/admin/sites', {
    method: 'POST',
    body: JSON.stringify({ category_id: categoryId, name: '坏站点', url: 'javascript:alert(1)' })
  });
  assert.equal(bad.res.status, 400);
});

test('网站支持 http 与 https 两份地址', async () => {
  const categories = await api('/api/admin/categories');
  const categoryId = categories.data[0].id;

  const created = await api('/api/admin/sites', {
    method: 'POST',
    body: JSON.stringify({
      category_id: categoryId,
      name: '内网服务',
      url_http: '192.168.1.100:3000',
      url_https: 'nas.example.com'
    })
  });
  assert.equal(created.res.status, 200);

  const list = await api('/api/admin/sites');
  const site = list.data.find((item) => item.name === '内网服务');
  assert.equal(site.url_http, 'http://192.168.1.100:3000/');
  assert.equal(site.url_https, 'https://nas.example.com/');
  // 主地址优先用 https
  assert.equal(site.url, 'https://nas.example.com/');

  // 只填 http 时主地址就是 http
  const onlyHttp = await api('/api/admin/sites', {
    method: 'POST',
    body: JSON.stringify({ category_id: categoryId, name: '仅 http', url_http: 'http://192.168.1.100:8080' })
  });
  assert.equal(onlyHttp.res.status, 200);
  const httpSite = (await api('/api/admin/sites')).data.find((item) => item.name === '仅 http');
  assert.equal(httpSite.url, 'http://192.168.1.100:8080/');
  assert.equal(httpSite.url_https, '');

  // 两份都为空要拒绝
  const empty = await api('/api/admin/sites', {
    method: 'POST',
    body: JSON.stringify({ category_id: categoryId, name: '空地址', url_http: '', url_https: '' })
  });
  assert.equal(empty.res.status, 400);

  // 危险协议仍然被拒绝
  const bad = await api('/api/admin/sites', {
    method: 'POST',
    body: JSON.stringify({ category_id: categoryId, name: '坏协议', url_https: 'javascript:alert(1)' })
  });
  assert.equal(bad.res.status, 400);
});

test('导入浏览器收藏夹（合并模式）', async () => {
  const imported = await api('/api/admin/import/bookmarks', {
    method: 'POST',
    body: JSON.stringify({
      categories: [
        {
          // 这个分类在「分类增删改与排序」里已经建好，应当直接复用
          name: '测试分类-改名',
          sites: [
            { name: '示例', url: 'https://imported.example.com' },
            { name: '重复地址', url: 'https://imported.example.com' },
            { name: '危险书签', url: 'javascript:alert(1)' }
          ]
        },
        { name: '导入新分类', sites: [{ name: '内网书签', url: 'http://192.168.1.100:3000' }] }
      ]
    })
  });
  assert.equal(imported.res.status, 200);
  assert.equal(imported.data.categories, 1);
  assert.equal(imported.data.sites, 2);
  assert.equal(imported.data.skipped, 1);
  assert.equal(imported.data.invalid, 1);

  const list = await api('/api/admin/sites');
  const site = list.data.find((item) => item.name === '示例');
  assert.ok(site);
  assert.equal(site.url, 'https://imported.example.com/');
  assert.equal(site.url_https, 'https://imported.example.com/');
  assert.match(site.icon, /favicon\.ico$/);

  const lan = list.data.find((item) => item.name === '内网书签');
  assert.equal(lan.url, 'http://192.168.1.100:3000/');
  assert.equal(lan.url_http, 'http://192.168.1.100:3000/');
});

test('天气接口需要城市参数', async () => {
  const missing = await api('/api/public/weather?city=');
  assert.equal(missing.res.status, 400);

  const publicData = await api('/api/public/data');
  assert.equal(typeof publicData.data.settings.weatherCity, 'string');
});

test('天气数据源设置校验与现象映射', async () => {
  const bad = await api('/api/admin/settings', {
    method: 'PUT',
    body: JSON.stringify({ weatherApi: 'not-exists' })
  });
  assert.equal(bad.res.status, 400);

  const ok = await api('/api/admin/settings', {
    method: 'PUT',
    body: JSON.stringify({ weatherApi: 'open-meteo', weatherCity: '杭州' })
  });
  assert.equal(ok.res.status, 200);

  const settings = await api('/api/admin/settings');
  assert.equal(settings.data.weatherApi, 'open-meteo');
  assert.equal(settings.data.weatherCity, '杭州');

  // 测试接口需要登录（这里不真正请求外部数据源）
  const saved = token;
  token = '';
  const unauthorized = await api('/api/admin/weather/test', {
    method: 'POST',
    body: JSON.stringify({ city: '杭州' })
  });
  assert.equal(unauthorized.res.status, 401);
  token = saved;

  // 纯函数：现象 → 图标键、数值解析、WMO 代码
  assert.equal(weather.iconFromText('雷阵雨'), 'storm');
  assert.equal(weather.iconFromText('小雪'), 'snow');
  assert.equal(weather.iconFromText('多云'), 'partly');
  assert.equal(weather.iconFromText('晴'), 'sun');
  assert.equal(weather.iconFromText('雾'), 'fog');
  assert.equal(weather.iconFromText('未知现象'), 'unknown');
  assert.equal(weather.toNumber('高温 14℃'), 14);
  assert.equal(weather.toNumber('低温 -3℃'), -3);
  assert.equal(weather.toNumber(14.3), 14.3);
  assert.equal(weather.toNumber(''), null);
  assert.equal(weather.wmoText(61), '小雨');
  assert.equal(weather.normalizeProvider('uapi'), 'uapi');
  assert.equal(weather.normalizeProvider('custom'), 'custom');
  assert.equal(weather.normalizeProvider('not-exists'), '');
  assert.deepEqual(weather.providerKeys(), ['uapi', 'open-meteo', 'custom']);
  assert.equal(
    weather.buildRegionText({ province: '浙江省', city: '杭州市', district: '西湖区' }),
    '浙江省 · 杭州市 · 西湖区'
  );
  assert.equal(
    weather.buildRegionText({ province: '北京市', city: '北京市', district: '朝阳区' }),
    '北京市 · 朝阳区'
  );
  assert.equal(
    weather.buildRegionText({ province: '北京市', city: '北京', district: '海淀区' }),
    '北京市 · 海淀区'
  );
  assert.deepEqual(weather.normalizeTarget({ lat: 31.23, lon: 121.47, city: '杭州' }), {
    city: '杭州',
    lat: 31.23,
    lon: 121.47
  });
});

test('自定义天气 API 与经纬度区级行政区', async () => {
  const requested = [];
  const mock = http.createServer((req, res) => {
    requested.push(req.url);
    res.setHeader('Content-Type', 'application/json');
    res.end(
      JSON.stringify({
        province: '浙江省',
        city: '杭州市',
        district: '西湖区',
        weather: '晴',
        temperature: 23,
        humidity: 50,
        wind: '东南风 2级',
        high: 28,
        low: 18,
        daily: [
          { date: '2026-12-18', text: '多云', high: 26, low: 17 },
          { date: '2026-12-19', text: '小雨', high: 24, low: 16 }
        ]
      })
    );
  });
  mock.listen(0, '127.0.0.1');
  await once(mock, 'listening');
  const port = mock.address().port;
  try {
    const badUrl = await api('/api/admin/settings', {
      method: 'PUT',
      body: JSON.stringify({ weatherCustomUrl: 'javascript:alert(1)' })
    });
    assert.equal(badUrl.res.status, 400);

    const saved = await api('/api/admin/settings', {
      method: 'PUT',
      body: JSON.stringify({
        weatherApi: 'custom',
        weatherCustomUrl: `http://127.0.0.1:${port}/weather?lat={lat}&lon={lon}&city={city}&key={key}`,
        weatherCustomKey: 'secret-key'
      })
    });
    assert.equal(saved.res.status, 200);

    const weatherRes = await api('/api/public/weather?lat=31.23&lon=121.47');
    assert.equal(weatherRes.res.status, 200);
    assert.equal(weatherRes.data.source, 'custom');
    assert.equal(weatherRes.data.regionText, '浙江省 · 杭州市 · 西湖区');
    assert.equal(weatherRes.data.district, '西湖区');
    assert.equal(weatherRes.data.temperature, 23);
    assert.equal(weatherRes.data.high, 28);
    assert.equal(weatherRes.data.daily.length, 2);
    assert.match(requested[0], /lat=31\.23&lon=121\.47/);
    assert.match(requested[0], /key=secret-key/);

    // 后台测试接口也应能用表单里的自定义地址
    const tested = await api('/api/admin/weather/test', {
      method: 'POST',
      body: JSON.stringify({
        city: '杭州',
        source: 'custom',
        customUrl: `http://127.0.0.1:${port}/weather?city={city}`,
        customKey: 'k'
      })
    });
    assert.equal(tested.res.status, 200);
    assert.equal(tested.data.results[0].ok, true);
    assert.equal(tested.data.results[0].sourceLabel, '自定义 API');

    // 自定义 API 配置（尤其 Key）不能暴露给公开接口
    const pub = await api('/api/public/data');
    assert.equal(pub.data.settings.weatherCustomUrl, undefined);
    assert.equal(pub.data.settings.weatherCustomKey, undefined);
  } finally {
    mock.close();
    await api('/api/admin/settings', {
      method: 'PUT',
      body: JSON.stringify({ weatherApi: 'uapi', weatherCustomUrl: '', weatherCustomKey: '' })
    });
  }
});

test('磁盘列表与小组件独立开关', async () => {
  const diskRes = await api('/api/public/disks');
  assert.equal(diskRes.res.status, 200);
  assert.ok(Array.isArray(diskRes.data.disks));
  for (const disk of diskRes.data.disks) {
    assert.equal(typeof disk.mount, 'string');
    assert.ok(disk.total > 0);
    assert.ok(disk.percent >= 0 && disk.percent <= 100);
  }

  const saved = await api('/api/admin/settings', {
    method: 'PUT',
    body: JSON.stringify({ weatherEnabled: false, diskEnabled: false, systemBoard: false })
  });
  assert.equal(saved.res.status, 200);
  let pub = await api('/api/public/data');
  assert.equal(pub.data.settings.weatherEnabled, false);
  assert.equal(pub.data.settings.diskEnabled, false);
  assert.equal(pub.data.settings.systemBoard, false);
  // 网页定位已移除，公开设置不再包含 weatherGeo
  assert.equal(pub.data.settings.weatherGeo, undefined);

  await api('/api/admin/settings', {
    method: 'PUT',
    body: JSON.stringify({ weatherEnabled: true, diskEnabled: true, systemBoard: true, weatherGeo: true })
  });
  pub = await api('/api/public/data');
  assert.equal(pub.data.settings.weatherEnabled, true);
  assert.equal(pub.data.settings.diskEnabled, true);
  assert.equal(pub.data.settings.systemBoard, true);
  assert.equal(pub.data.settings.weatherGeo, undefined);
});

test('IPv6 监听默认关闭且可按需主动开启', async () => {
  const defaults = await api('/api/admin/settings');
  assert.equal(defaults.data.ipv6Enabled, '0');
  let pub = await api('/api/public/data');
  assert.equal(pub.data.settings.ipv6Enabled, undefined);

  const on = await api('/api/admin/settings', {
    method: 'PUT',
    body: JSON.stringify({ ipv6Enabled: true })
  });
  assert.equal(on.res.status, 200);
  const enabled = await api('/api/admin/settings');
  assert.equal(enabled.data.ipv6Enabled, '1');
  pub = await api('/api/public/data');
  assert.equal(pub.data.settings.ipv6Enabled, undefined);

  const backup = await api('/api/admin/export');
  const saved = backup.data.settings.find((item) => item.key === 'ipv6Enabled');
  assert.equal(saved && saved.value, '1');

  await api('/api/admin/settings', { method: 'PUT', body: JSON.stringify({ ipv6Enabled: false }) });
  const off = await api('/api/admin/settings');
  assert.equal(off.data.ipv6Enabled, '0');
});

test('主题色与背景设置校验', async () => {
  const bad = await api('/api/admin/settings', {
    method: 'PUT',
    body: JSON.stringify({ accent: 'red' })
  });
  assert.equal(bad.res.status, 400);

  const ok = await api('/api/admin/settings', {
    method: 'PUT',
    body: JSON.stringify({ accent: '#22c55e', title: '测试导航' })
  });
  assert.equal(ok.res.status, 200);

  const publicData = await api('/api/public/data');
  assert.equal(publicData.data.settings.accent, '#22c55e');
  assert.equal(publicData.data.settings.title, '测试导航');
  assert.match(publicData.res.headers.get('permissions-policy') || '', /geolocation=\(\)/);
});

test('图片上传与静态访问', async () => {
  // 1x1 透明 PNG
  const png = Buffer.from(
    'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==',
    'base64'
  );
  const uploaded = await api('/api/admin/upload', {
    method: 'POST',
    body: JSON.stringify({
      mime: 'image/png',
      filename: 'test.png',
      data: `data:image/png;base64,${png.toString('base64')}`
    })
  });
  assert.equal(uploaded.res.status, 200);
  assert.match(uploaded.data.url, /^\/uploads\/.+\.png$/);

  const image = await fetch(base + uploaded.data.url);
  assert.equal(image.status, 200);
  assert.equal(image.headers.get('content-type'), 'image/png');
  assert.match(image.headers.get('content-security-policy'), /sandbox/);
});

test('导出后可以完整导入恢复', async () => {
  const exported = await api('/api/admin/export');
  assert.equal(exported.res.status, 200);
  assert.ok(Array.isArray(exported.data.categories));
  assert.ok(Array.isArray(exported.data.sites));

  const before = {
    categories: exported.data.categories.length,
    sites: exported.data.sites.length,
    engines: exported.data.search_engines.length
  };

  const imported = await api('/api/admin/import', {
    method: 'POST',
    body: JSON.stringify(exported.data)
  });
  assert.equal(imported.res.status, 200);
  assert.equal(imported.data.categories, before.categories);
  assert.equal(imported.data.sites, before.sites);
  assert.equal(imported.data.engines, before.engines);

  const publicData = await api('/api/public/data');
  assert.equal(publicData.data.categories.length, before.categories);
  assert.equal(publicData.data.sites.length, before.sites);
});

test('SPA 路由回退与未知接口 404', async () => {
  const page = await fetch(base + '/admin');
  assert.equal(page.status, 200);
  assert.match(await page.text(), /<div id="app"><\/div>/);

  const missing = await fetch(base + '/api/not-found');
  assert.equal(missing.status, 404);
});

test('系统状态板接口', async () => {
  const { res, data } = await api('/api/public/system');
  assert.equal(res.status, 200);
  assert.ok(data.cpu && typeof data.cpu.cores === 'number');
  assert.ok(data.memory && data.memory.total > 0);
  assert.ok(data.disk === null || typeof data.disk.percent === 'number');
  assert.ok(Array.isArray(data.addresses.ipv4));
  assert.ok(Array.isArray(data.addresses.ipv6));
  assert.equal(typeof data.uptime, 'number');

  // 状态板开关（后台「小组件」）
  const off = await api('/api/admin/settings', {
    method: 'PUT',
    body: JSON.stringify({ systemBoard: false })
  });
  assert.equal(off.res.status, 200);
  assert.equal((await api('/api/public/data')).data.settings.systemBoard, false);
  await api('/api/admin/settings', {
    method: 'PUT',
    body: JSON.stringify({ systemBoard: true })
  });
});

test('网站支持内网地址 lan_url', async () => {
  const categories = await api('/api/admin/categories');
  const categoryId = categories.data[0].id;
  const created = await api('/api/admin/sites', {
    method: 'POST',
    body: JSON.stringify({
      category_id: categoryId,
      name: '内网站点',
      url_https: 'nas.example.com',
      lan_url: '192.168.1.100:8080'
    })
  });
  assert.equal(created.res.status, 200);

  const publicData = await api('/api/public/data');
  const site = publicData.data.sites.find((item) => item.name === '内网站点');
  assert.equal(site.lan_url, 'http://192.168.1.100:8080/');
  assert.equal(site.url, 'https://nas.example.com/');
});

test('服务发现扫描与一键生成卡片', async () => {
  const saved = token;
  token = '';
  const unauthorized = await api('/api/admin/discovery');
  assert.equal(unauthorized.res.status, 401);
  token = saved;

  const scan = await api('/api/admin/discovery');
  assert.equal(scan.res.status, 200);
  assert.ok(Array.isArray(scan.data.candidates));
  assert.equal(typeof scan.data.docker.available, 'boolean');
  assert.equal(typeof scan.data.ports.available, 'boolean');
  assert.equal(typeof scan.data.lanIp, 'string');

  // 服务指纹：按镜像 / 容器名识别，数据库类归为依赖组件
  assert.equal(discovery.identify({ image: 'jellyfin/jellyfin:latest', name: 'jellyfin' }).name, 'Jellyfin');
  assert.equal(discovery.identify({ image: 'postgres:16', name: 'db' }).dependency, true);
  assert.equal(discovery.identify({ image: 'some/unknown-app', name: 'my-app' }), null);

  // host 网络容器没有端口映射：靠服务指纹端口 / 暴露端口 + 监听端口判定
  const noPorts = { ports: [] };
  const gitea = discovery.identify({ image: 'gitea/gitea:1.22', name: 'gitea' });
  assert.equal(discovery.pickDockerPort(noPorts, gitea, { exposedPorts: [], listening: [22, 3000] }), 3000);
  assert.equal(discovery.pickDockerPort(noPorts, gitea, { exposedPorts: [3000], listening: [3000] }), 3000);
  // 指纹端口没有实际监听时不生成无效卡片
  assert.equal(discovery.pickDockerPort(noPorts, gitea, { exposedPorts: [3000], listening: [8080] }), 0);
  // 未识别镜像：使用暴露端口 + 监听端口
  assert.equal(discovery.pickDockerPort(noPorts, null, { exposedPorts: [8080], listening: [8080] }), 8080);
  // 普通端口映射仍优先取发布端口
  const mapped = { ports: [{ privatePort: 80, publicPort: 18080, type: 'tcp' }] };
  assert.equal(discovery.pickDockerPort(mapped, gitea, { exposedPorts: [80], listening: [] }), 18080);
  // 监听列表不可用（扫描失败）时，退回服务指纹的默认端口
  const navidrome = discovery.identify({ image: 'deluan/navidrome:latest', name: 'music' });
  assert.equal(discovery.pickDockerPort(noPorts, navidrome, { exposedPorts: [], listening: [] }), 4533);
  // 未识别镜像且没有暴露端口时无法确定端口，不生成卡片
  assert.equal(discovery.pickDockerPort(noPorts, null, { exposedPorts: [], listening: [8080] }), 0);

  const applied = await api('/api/admin/discovery/apply', {
    method: 'POST',
    body: JSON.stringify({
      category_name: '服务发现测试',
      items: [
        { name: '发现的 A', url: 'http://127.0.0.1:18080', description: '端口 18080' },
        { name: '发现的 B', url: 'http://127.0.0.1:18081' },
        { name: '发现的重复项', url: 'http://127.0.0.1:18080' }
      ]
    })
  });
  assert.equal(applied.res.status, 200);
  assert.equal(applied.data.created, 2);
  assert.equal(applied.data.skipped, 1);

  const list = await api('/api/admin/sites');
  assert.equal(list.data.filter((item) => item.name === '发现的 A').length, 1);
  const categories = await api('/api/admin/categories');
  assert.ok(categories.data.some((cat) => cat.name === '服务发现测试'));
});

test('Docker host 网络容器可被发现（mock Docker API）', async () => {
  const serverPort = Number(new URL(base).port);
  const mock = http.createServer((req, res) => {
    res.setHeader('Content-Type', 'application/json');
    if (req.url.startsWith('/containers/json')) {
      res.end(
        JSON.stringify([
          {
            Id: 'abc123def4567890',
            Names: ['/gitea'],
            Image: 'gitea/gitea:1.22',
            State: 'running',
            HostConfig: { NetworkMode: 'host' },
            Ports: []
          }
        ])
      );
      return;
    }
    if (req.url === '/containers/abc123def456/json') {
      res.end(
        JSON.stringify({
          HostConfig: { NetworkMode: 'host' },
          Config: { ExposedPorts: { [`${serverPort}/tcp`]: {} } }
        })
      );
      return;
    }
    res.statusCode = 404;
    res.end('{}');
  });
  mock.listen(0, '127.0.0.1');
  await once(mock, 'listening');
  const previous = process.env.DOCKER_HOST;
  process.env.DOCKER_HOST = `tcp://127.0.0.1:${mock.address().port}`;
  try {
    const result = await discovery.discover({ existingUrls: [] });
    assert.equal(result.docker.available, true);
    const gitea = result.candidates.find((item) => item.source === 'docker' && item.container === 'gitea');
    assert.ok(gitea, '应识别出 host 网络下的 Gitea 容器');
    assert.equal(gitea.port, serverPort);
    assert.equal(gitea.name, 'Gitea');
  } finally {
    if (previous === undefined) delete process.env.DOCKER_HOST;
    else process.env.DOCKER_HOST = previous;
    mock.close();
  }
});

test('访问密码保护整站门禁', async () => {
  const tooShort = await api('/api/admin/settings', {
    method: 'PUT',
    body: JSON.stringify({ accessPassword: '123' })
  });
  assert.equal(tooShort.res.status, 400);

  const set = await api('/api/admin/settings', {
    method: 'PUT',
    body: JSON.stringify({ accessPassword: 'open-sesame' })
  });
  assert.equal(set.res.status, 200);
  assert.equal(set.data.accessPasswordSet, true);

  const blocked = await api('/api/public/data');
  assert.equal(blocked.res.status, 401);
  assert.equal(blocked.data.code, 'ACCESS_REQUIRED');

  const wrong = await api('/api/access/login', {
    method: 'POST',
    body: JSON.stringify({ password: 'nope' })
  });
  assert.equal(wrong.res.status, 401);

  const login = await fetch(base + '/api/access/login', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ password: 'open-sesame' })
  });
  assert.equal(login.status, 200);
  const setCookie = login.headers.get('set-cookie') || '';
  assert.match(setCookie, /navhub_access=/);
  const cookiePair = setCookie.split(';')[0];

  const withCookie = await fetch(base + '/api/public/data', { headers: { Cookie: cookiePair } });
  assert.equal(withCookie.status, 200);

  const status = await api('/api/access/status');
  assert.equal(status.data.required, true);
  assert.equal(status.data.authed, false);

  // 清除密码，恢复开放访问
  const cleared = await api('/api/admin/settings', {
    method: 'PUT',
    body: JSON.stringify({ accessPassword: '' })
  });
  assert.equal(cleared.res.status, 200);
  assert.equal(cleared.data.accessPasswordSet, false);

  const open = await api('/api/public/data');
  assert.equal(open.res.status, 200);
});

test('管理员用户名可修改并返回新 Token', async () => {
  const noAuth = await fetch(base + '/api/admin/username', {
    method: 'PUT',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ username: '新名字' })
  });
  assert.equal(noAuth.status, 401);

  for (const bad of ['', 'a', '带 空格', 'bad!name']) {
    const { res } = await api('/api/admin/username', {
      method: 'PUT',
      body: JSON.stringify({ username: bad })
    });
    assert.equal(res.status, 400);
  }

  const renamed = await api('/api/admin/username', {
    method: 'PUT',
    body: JSON.stringify({ username: '导航管理员' })
  });
  assert.equal(renamed.res.status, 200);
  assert.equal(renamed.data.username, '导航管理员');
  assert.ok(renamed.data.token);
  const newToken = renamed.data.token;

  // 旧 Token 仍可用，但 /me 以数据库为准返回新用户名；同时返回的新 Token 对应新用户名
  token = newToken;
  const me = await api('/api/admin/me');
  assert.equal(me.data.username, '导航管理员');

  const oldLogin = await api('/api/admin/login', {
    method: 'POST',
    body: JSON.stringify({ username: 'tester', password: 'test-password-123' })
  });
  assert.equal(oldLogin.res.status, 401);

  const newLogin = await api('/api/admin/login', {
    method: 'POST',
    body: JSON.stringify({ username: '导航管理员', password: 'test-password-123' })
  });
  assert.equal(newLogin.res.status, 200);
  assert.equal(newLogin.data.username, '导航管理员');

  // 改回原用户名，避免影响后续依赖 tester 的用例
  const restored = await api('/api/admin/username', {
    method: 'PUT',
    body: JSON.stringify({ username: 'tester' })
  });
  assert.equal(restored.res.status, 200);
  token = restored.data.token;
  const meBack = await api('/api/admin/me');
  assert.equal(meBack.data.username, 'tester');
});

test('连续登录失败会触发限流', async () => {
  for (let i = 0; i < 8; i += 1) {
    const { res } = await api('/api/admin/login', {
      method: 'POST',
      body: JSON.stringify({ username: 'tester', password: `wrong-${i}` })
    });
    assert.equal(res.status, 401);
  }
  const { res, data } = await api('/api/admin/login', {
    method: 'POST',
    body: JSON.stringify({ username: 'tester', password: 'test-password-123' })
  });
  assert.equal(res.status, 429);
  assert.match(data.error, /尝试次数过多/);
});

test('监控检测返回前端表格需要的字段', async () => {
  const siteList = await api('/api/admin/sites');
  for (const site of siteList.data) {
    await api(`/api/admin/sites/${site.id}`, { method: 'DELETE' });
  }

  const categories = await api('/api/admin/categories');
  const categoryId = categories.data[0].id;
  const created = await api('/api/admin/sites', {
    method: 'POST',
    body: JSON.stringify({
      category_id: categoryId,
      name: '本地健康检查',
      url: `${base}/api/health`,
      description: ''
    })
  });
  assert.equal(created.res.status, 200);

  const checked = await api('/api/admin/monitor/check', { method: 'POST' });
  assert.equal(checked.res.status, 200);
  assert.equal(checked.data.length, 1);
  assert.equal(checked.data[0].ok, 1);
  assert.equal(checked.data[0].code, 200);
  assert.ok(checked.data[0].id);
  assert.ok(checked.data[0].checked_at);
});
