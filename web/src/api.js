const TOKEN_KEY = 'navhub_token';

export function getToken() {
  return localStorage.getItem(TOKEN_KEY) || '';
}

export function setToken(token) {
  if (token) localStorage.setItem(TOKEN_KEY, token);
  else localStorage.removeItem(TOKEN_KEY);
}

async function request(url, options = {}) {
  const headers = { 'Content-Type': 'application/json', ...(options.headers || {}) };
  const token = getToken();
  if (token) headers.Authorization = `Bearer ${token}`;

  const res = await fetch(url, { ...options, headers });
  const data = await res.json().catch(() => null);

  if (res.status === 401 && !url.endsWith('/admin/login')) {
    // 整站访问密码：不是登录态问题，不能清 token / 跳登录页，交给首页弹门禁
    if (data && data.code === 'ACCESS_REQUIRED') {
      const err = new Error(data.error || '需要访问密码');
      err.code = 'ACCESS_REQUIRED';
      throw err;
    }
    setToken('');
    // silent：只在后台悄悄探测登录态，失败时不跳登录页（首页用）
    if (!options.silent && !location.pathname.startsWith('/login')) {
      location.href = '/login';
    }
    throw new Error('未登录或登录已过期');
  }

  if (!res.ok) throw new Error((data && data.error) || `请求失败 (${res.status})`);
  return data;
}

const get = (url, options) => request(url, options);
const post = (url, body) => request(url, { method: 'POST', body: JSON.stringify(body || {}) });
const put = (url, body) => request(url, { method: 'PUT', body: JSON.stringify(body || {}) });
const del = (url) => request(url, { method: 'DELETE' });

export const api = {
  // 公开
  publicData: () => get('/api/public/data'),
  weather: (params) => {
    const query = new URLSearchParams();
    if (typeof params === 'string') {
      if (params) query.set('city', params);
    } else if (params && typeof params === 'object') {
      if (params.city) query.set('city', params.city);
      if (params.lat !== undefined && params.lat !== null && params.lat !== '') query.set('lat', params.lat);
      if (params.lon !== undefined && params.lon !== null && params.lon !== '') query.set('lon', params.lon);
    }
    return get(`/api/public/weather?${query.toString()}`);
  },
  systemStatus: () => get('/api/public/system'),
  disks: () => get('/api/public/disks'),

  // 整站访问密码
  accessStatus: () => get('/api/access/status', { silent: true }),
  accessLogin: (password) => post('/api/access/login', { password }),
  accessLogout: () => post('/api/access/logout'),

  // 认证
  login: (username, password) => post('/api/admin/login', { username, password }),
  me: (options) => get('/api/admin/me', options),
  updateUsername: (username) => put('/api/admin/username', { username }),
  changePassword: (oldPassword, newPassword) =>
    put('/api/admin/password', { oldPassword, newPassword }),

  // 分类
  categories: () => get('/api/admin/categories'),
  createCategory: (name) => post('/api/admin/categories', { name }),
  updateCategory: (id, body) => put(`/api/admin/categories/${id}`, body),
  deleteCategory: (id) => del(`/api/admin/categories/${id}`),
  reorderCategories: (ids) => post('/api/admin/categories/reorder', { ids }),

  // 网站
  sites: () => get('/api/admin/sites'),
  createSite: (body) => post('/api/admin/sites', body),
  updateSite: (id, body) => put(`/api/admin/sites/${id}`, body),
  deleteSite: (id) => del(`/api/admin/sites/${id}`),
  reorderSites: (categoryId, ids) => post('/api/admin/sites/reorder', { category_id: categoryId, ids }),

  // 搜索引擎
  engines: () => get('/api/admin/search-engines'),
  createEngine: (body) => post('/api/admin/search-engines', body),
  updateEngine: (id, body) => put(`/api/admin/search-engines/${id}`, body),
  deleteEngine: (id) => del(`/api/admin/search-engines/${id}`),

  // 设置
  settings: () => get('/api/admin/settings'),
  saveSettings: (body) => put('/api/admin/settings', body),

  // 天气
  weatherTest: (city, source, extra = {}) =>
    post('/api/admin/weather/test', { city, source, ...extra }),

  // 上传
  upload: async (file) => {
    const base64 = await fileToBase64(file);
    return post('/api/admin/upload', {
      mime: file.type,
      filename: file.name,
      data: `data:${file.type};base64,${base64}`
    });
  },

  // 监控
  monitorStatus: () => get('/api/admin/monitor/status'),
  monitorCheck: () => post('/api/admin/monitor/check'),

  // 导入 / 导出
  importData: (data) => post('/api/admin/import', data),
  importBookmarks: (categories) => post('/api/admin/import/bookmarks', { categories }),
  exportUrl: () => '/api/admin/export',

  // 服务发现
  discovery: () => get('/api/admin/discovery'),
  applyDiscovery: (body) => post('/api/admin/discovery/apply', body)
};

function fileToBase64(file) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result).split(',')[1] || '');
    reader.onerror = reject;
    reader.readAsDataURL(file);
  });
}
