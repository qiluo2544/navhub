/**
 * 天气数据：支持多个可切换的数据源，全部由后端代理（前端只请求同源接口，配合 CSP connect-src 'self'）。
 *
 *   uapi        UAPI（uapis.cn）        免 Key，支持城市名或经纬度；经纬度查询会返回区级行政区
 *   open-meteo  Open-Meteo              免 Key，全球覆盖，支持城市名或经纬度
 *   custom      自定义 API              管理后台填写 URL 模板与可选 Key，返回 JSON 由本模块归一化
 *
 * 统一输出结构（前端只认这一份）：
 *   { source, sourceLabel, fallbackFrom, fallbackLabel, city, province, district, region, regionText,
 *     text, icon, temperature, feelsLike, humidity, windText, aqi, aqiText, high, low,
 *     daily: [{ date, weekday, label, text, icon, high, low }], updatedAt }
 *
 * 选中的源失败时按 FALLBACK_ORDER 自动回退，并在结果里标出实际使用的源。
 */
const TIMEOUT = 8000;
const CACHE_TTL = 30 * 60 * 1000;
const CACHE_MAX = 200;
const FALLBACK_ORDER = ['uapi', 'open-meteo'];

const cache = new Map();

/* ---------------- 天气现象 → 图标 ---------------- */

// 图标键：sun / partly / cloud / fog / rain / storm / snow / unknown
function iconFromText(text) {
  const value = String(text || '');
  if (/雷|冰雹/.test(value)) return 'storm';
  if (/雪/.test(value)) return 'snow';
  if (/雨/.test(value)) return 'rain';
  if (/雾|霾|沙尘|浮尘|扬沙/.test(value)) return 'fog';
  if (/多云|少云|晴间/.test(value)) return 'partly';
  if (/阴/.test(value)) return 'cloud';
  if (/晴/.test(value)) return 'sun';
  return 'unknown';
}

// WMO 天气代码（Open-Meteo）→ 中文现象
const WMO = {
  0: '晴',
  1: '大部晴朗',
  2: '多云',
  3: '阴',
  45: '雾',
  48: '雾凇',
  51: '毛毛雨',
  53: '小雨',
  55: '中雨',
  56: '冻毛毛雨',
  57: '冻雨',
  61: '小雨',
  63: '中雨',
  65: '大雨',
  66: '冻雨',
  67: '强冻雨',
  71: '小雪',
  73: '中雪',
  75: '大雪',
  77: '雪粒',
  80: '阵雨',
  81: '强阵雨',
  82: '暴雨',
  85: '阵雪',
  86: '强阵雪',
  95: '雷阵雨',
  96: '雷阵雨伴冰雹',
  99: '强雷阵雨伴冰雹'
};

function wmoText(code) {
  return WMO[Number(code)] || '未知';
}

/* ---------------- 工具 ---------------- */

// 兼容 "高温 14℃" / "低温 3℃" / "15" / 14.3 这类写法
function toNumber(value) {
  if (typeof value === 'number') return Number.isFinite(value) ? value : null;
  const match = /-?\d+(\.\d+)?/.exec(String(value ?? ''));
  if (!match) return null;
  const num = Number(match[0]);
  return Number.isFinite(num) ? num : null;
}

function round(value) {
  const num = toNumber(value);
  return num === null ? null : Math.round(num);
}

function pickNumber(...values) {
  for (const value of values) {
    const num = toNumber(value);
    if (num !== null) return num;
  }
  return null;
}

function pickText(...values) {
  for (const value of values) {
    if (typeof value === 'string' && value.trim()) return value.trim();
    if (typeof value === 'number' && Number.isFinite(value)) return String(value);
  }
  return '';
}

async function fetchJson(url, headers = {}) {
  const res = await fetch(url, {
    signal: AbortSignal.timeout(TIMEOUT),
    headers: { 'User-Agent': 'Mozilla/5.0 (compatible; NavHub/1.6)', Accept: 'application/json', ...headers }
  });
  if (!res.ok) throw new Error(`上游返回 ${res.status}`);
  return res.json();
}

function weekdayOf(date) {
  const parsed = new Date(`${date}T00:00:00`);
  if (Number.isNaN(parsed.getTime())) return '';
  return new Intl.DateTimeFormat('zh-CN', { weekday: 'short' }).format(parsed);
}

const DAY_LABELS = ['明天', '后天'];

function buildDaily(list) {
  return list.slice(0, 2).map((day, index) => ({
    date: day.date || '',
    weekday: day.weekday || '',
    label: DAY_LABELS[index] || day.weekday || '',
    text: day.text || '',
    icon: iconFromText(day.text),
    high: round(day.high),
    low: round(day.low)
  }));
}

function stripRegionSuffix(name) {
  return String(name || '').replace(/(特别行政区|维吾尔自治区|壮族自治区|回族自治区|自治区|省|市)$/u, '');
}

/** 行政区展示：省 · 市 · 区（去重后拼接，直辖市不会重复出现）。 */
function buildRegionText(parts = {}) {
  const list = [parts.province, parts.city, parts.district]
    .map((item) => String(item || '').trim())
    .filter(Boolean);
  const unique = [];
  for (const item of list) {
    if (unique.includes(item)) continue;
    if (unique.some((existing) => stripRegionSuffix(existing) === stripRegionSuffix(item))) continue;
    unique.push(item);
  }
  return unique.join(' · ');
}

/** 统一请求目标：支持传入城市字符串或 { city, lat, lon }。 */
function normalizeTarget(input) {
  if (typeof input === 'string') return { city: input.trim(), lat: null, lon: null };
  const obj = input && typeof input === 'object' ? input : {};
  const city = String(obj.city ?? '').trim();
  const hasRaw = obj.lat !== undefined && obj.lat !== null && obj.lat !== '' &&
    obj.lon !== undefined && obj.lon !== null && obj.lon !== '';
  const lat = hasRaw ? Number(obj.lat) : NaN;
  const lon = hasRaw ? Number(obj.lon) : NaN;
  const valid =
    Number.isFinite(lat) && Number.isFinite(lon) && Math.abs(lat) <= 90 && Math.abs(lon) <= 180;
  return { city, lat: valid ? lat : null, lon: valid ? lon : null };
}

function hasCoords(target) {
  return target.lat !== null && target.lon !== null;
}

/* ---------------- UAPI ---------------- */

const UAPI_URL = 'https://uapis.cn/api/v1/misc/weather';

async function fetchUapi(target) {
  const query = hasCoords(target)
    ? `lat=${target.lat}&lon=${target.lon}`
    : `city=${encodeURIComponent(target.city)}`;
  const data = await fetchJson(`${UAPI_URL}?${query}&lang=zh&forecast=true&extended=true`);
  if (!data || (!data.city && data.temperature === undefined)) {
    throw new Error(data && data.error ? String(data.error) : '接口没有返回天气数据');
  }

  const forecast = Array.isArray(data.forecast) ? data.forecast : [];
  const today = forecast[0] || {};
  const province = String(data.province || '').trim();
  const city = String(data.city || target.city || '').trim();
  const district = String(data.district || '').trim();

  return {
    city,
    province,
    district,
    region: province,
    regionText: buildRegionText({ province, city, district }),
    text: data.weather || today.weather_day || '',
    temperature: round(data.temperature),
    feelsLike: round(data.feels_like),
    humidity: round(data.humidity ?? today.humidity),
    windText: [data.wind_direction, data.wind_power].filter(Boolean).join(' '),
    aqi: round(data.aqi),
    aqiText: data.aqi_category || '',
    high: round(data.temp_max ?? today.temp_max),
    low: round(data.temp_min ?? today.temp_min),
    reportTime: data.report_time || '',
    daily: buildDaily(
      forecast.slice(1).map((day) => ({
        date: day.date,
        weekday: day.week || weekdayOf(day.date),
        text: day.weather_day || day.weather_night || '',
        high: day.temp_max,
        low: day.temp_min
      }))
    )
  };
}

/** 仅取行政区信息（用于 Open-Meteo / 自定义接口没有返回区县时的补全）。 */
async function lookupRegionByCoords(lat, lon) {
  try {
    const data = await fetchJson(
      `${UAPI_URL}?lat=${lat}&lon=${lon}&lang=zh&forecast=false&extended=false`
    );
    if (!data) return null;
    const province = String(data.province || '').trim();
    const city = String(data.city || '').trim();
    const district = String(data.district || '').trim();
    if (!province && !city && !district) return null;
    return { province, city, district };
  } catch {
    return null;
  }
}

/* ---------------- Open-Meteo ---------------- */

const GEOCODE_URL = 'https://geocoding-api.open-meteo.com/v1/search';
const FORECAST_URL = 'https://api.open-meteo.com/v1/forecast';

// 同名地点很多（搜「杭州」第一条是云南迪庆的小村），按名称匹配 + 行政级别 + 人口综合打分
function scorePlace(place, city) {
  const name = String(place.name || '');
  let score = 0;
  if (name === `${city}市`) score += 55;
  else if (name === city) score += 50;
  if (place.country_code === 'CN') score += 10;
  if (/^PPLC|^PPLA/.test(String(place.feature_code || ''))) score += 15;
  score += Math.min(30, Math.log10((Number(place.population) || 0) + 1) * 5);
  return score;
}

async function geocode(city) {
  const variants = [city];
  // 中文城市名补一个「市」再搜一次：Open-Meteo 对「杭州市」这类写法匹配更准
  if (/^[\u4e00-\u9fa5]{2,4}$/.test(city) && !city.endsWith('市')) variants.push(`${city}市`);

  const candidates = [];
  for (const name of variants) {
    const geo = await fetchJson(
      `${GEOCODE_URL}?name=${encodeURIComponent(name)}&count=10&language=zh&format=json`
    );
    if (Array.isArray(geo.results)) candidates.push(...geo.results);
  }
  if (!candidates.length) throw new Error(`找不到城市「${city}」`);

  candidates.sort((a, b) => scorePlace(b, city) - scorePlace(a, city));
  return candidates[0];
}

async function fetchOpenMeteo(target) {
  let latitude;
  let longitude;
  let city = target.city;
  let province = '';
  let district = '';

  if (hasCoords(target)) {
    latitude = target.lat;
    longitude = target.lon;
    city = target.city || '当前位置';
    const region = await lookupRegionByCoords(latitude, longitude);
    if (region) {
      province = region.province;
      city = region.city || city;
      district = region.district;
    }
  } else {
    const place = await geocode(target.city);
    latitude = place.latitude;
    longitude = place.longitude;
    city = place.name || target.city;
    province = place.admin1 || '';
  }

  const forecast = await fetchJson(
    `${FORECAST_URL}?latitude=${latitude}&longitude=${longitude}` +
      '&current=temperature_2m,relative_humidity_2m,apparent_temperature,weather_code,wind_speed_10m' +
      '&daily=weather_code,temperature_2m_max,temperature_2m_min' +
      '&timezone=auto&forecast_days=3'
  );

  const current = forecast.current || {};
  const daily = forecast.daily || {};
  const days = Array.isArray(daily.time) ? daily.time : [];
  const wind = toNumber(current.wind_speed_10m);

  return {
    city,
    province,
    district,
    region: province,
    regionText: buildRegionText({ province, city, district }),
    text: wmoText(current.weather_code),
    temperature: round(current.temperature_2m),
    feelsLike: round(current.apparent_temperature),
    humidity: round(current.relative_humidity_2m),
    windText: wind === null ? '' : `${Math.round(wind)} km/h`,
    aqi: null,
    aqiText: '',
    high: round(daily.temperature_2m_max ? daily.temperature_2m_max[0] : null),
    low: round(daily.temperature_2m_min ? daily.temperature_2m_min[0] : null),
    reportTime: current.time || '',
    daily: buildDaily(
      days.slice(1).map((date, index) => {
        const i = index + 1;
        return {
          date,
          weekday: weekdayOf(date),
          text: wmoText(daily.weather_code ? daily.weather_code[i] : 0),
          high: daily.temperature_2m_max ? daily.temperature_2m_max[i] : null,
          low: daily.temperature_2m_min ? daily.temperature_2m_min[i] : null
        };
      })
    )
  };
}

/* ---------------- 自定义 API ---------------- */

function fillCustomTemplate(template, target, key) {
  const values = {
    city: target.city || '',
    lat: target.lat ?? '',
    lon: target.lon ?? '',
    key: key || ''
  };
  return String(template).replace(/\{(city|lat|lon|key)\}/g, (_, name) =>
    encodeURIComponent(String(values[name] ?? ''))
  );
}

function normalizeCustomPayload(payload, target) {
  if (!payload || typeof payload !== 'object' || Array.isArray(payload)) {
    throw new Error('接口返回不是 JSON 对象');
  }
  const nestedData =
    payload.data && typeof payload.data === 'object' && !Array.isArray(payload.data) ? payload.data : null;
  const root = nestedData && (
    nestedData.temperature !== undefined || nestedData.temp !== undefined ||
    nestedData.weather !== undefined || nestedData.city !== undefined || nestedData.current !== undefined
  ) ? nestedData : payload;

  const current =
    root.current && typeof root.current === 'object' ? root.current :
    root.now && typeof root.now === 'object' ? root.now : {};
  const forecastRaw = Array.isArray(root.forecast) ? root.forecast : [];
  const dailyRaw = Array.isArray(root.daily) ? root.daily : Array.isArray(root.days) ? root.days : [];
  const today = forecastRaw[0] || dailyRaw[0] || {};

  const temperature = pickNumber(
    root.temperature, root.temp, root.temp_c, root.tempC,
    current.temperature, current.temp
  );
  const text = pickText(
    root.weather, root.text, root.condition, root.weatherText, root.description,
    current.weather, current.text,
    current.condition && typeof current.condition === 'object' ? current.condition.text : current.condition,
    today.weather_day, today.weather, today.text
  );
  if (temperature === null && !text) throw new Error('返回中没有温度或天气现象字段');

  const province = pickText(root.province, root.state, root.region, payload.province);
  const city = pickText(root.city, root.name, root.location && root.location.city, payload.city) ||
    target.city || '';
  const district = pickText(root.district, root.county, root.areaName, root.area_name, payload.district);

  let future = [];
  if (dailyRaw.length) future = dailyRaw.slice(0, 2);
  else if (forecastRaw.length > 1) future = forecastRaw.slice(1, 3);
  const daily = buildDaily(
    future.map((item) => {
      const day = item && typeof item === 'object' ? item : {};
      return {
        date: day.date || day.time || '',
        weekday: day.weekday || day.week || '',
        text: pickText(day.weather_day, day.weather, day.text, day.condition, day.weather_night),
        high: pickNumber(day.temp_max, day.high, day.temperatureMax, day.tempMax),
        low: pickNumber(day.temp_min, day.low, day.temperatureMin, day.tempMin)
      };
    })
  );

  return {
    city,
    province,
    district,
    region: province,
    regionText: buildRegionText({ province, city, district }),
    text,
    temperature: round(temperature),
    feelsLike: round(pickNumber(
      root.feelsLike, root.feels_like, root.apparent_temperature,
      current.feelsLike, current.apparent_temperature
    )),
    humidity: round(pickNumber(root.humidity, current.humidity)),
    windText: pickText(
      root.windText, root.wind, root.wind_direction,
      [root.wind_direction, root.wind_power].filter(Boolean).join(' '),
      [current.wind_direction, current.wind_power].filter(Boolean).join(' ')
    ),
    aqi: round(root.aqi),
    aqiText: pickText(root.aqiText, root.aqi_category),
    high: round(pickNumber(
      root.high, root.temp_max, root.tempMax, root.temperatureMax,
      current.high, today.temp_max, today.high, today.tempMax
    )),
    low: round(pickNumber(
      root.low, root.temp_min, root.tempMin, root.temperatureMin,
      current.low, today.temp_min, today.low, today.tempMin
    )),
    reportTime: pickText(root.reportTime, root.report_time, current.time),
    daily
  };
}

async function fetchCustom(target, config = {}) {
  const template = String(config.url || '').trim();
  if (!template) throw new Error('未配置自定义 API 地址');
  const key = String(config.key || '').trim();
  const url = fillCustomTemplate(template, target, key);
  const headers = {};
  if (key && !/\{key\}/.test(template)) {
    headers.Authorization = `Bearer ${key}`;
    headers['X-API-Key'] = key;
  }
  const payload = await fetchJson(url, headers);
  return normalizeCustomPayload(payload, target);
}

/* ---------------- 对外接口 ---------------- */

const PROVIDERS = {
  uapi: { label: 'UAPI', fetch: (target) => fetchUapi(target) },
  'open-meteo': { label: 'Open-Meteo', fetch: (target) => fetchOpenMeteo(target) },
  custom: { label: '自定义 API', fetch: (target, options = {}) => fetchCustom(target, options.custom || {}) }
};

function providerKeys() {
  return Object.keys(PROVIDERS);
}

function normalizeProvider(value) {
  const key = String(value || '').trim();
  return PROVIDERS[key] ? key : '';
}

function withSource(data, key, requested) {
  return {
    source: key,
    sourceLabel: PROVIDERS[key].label,
    fallbackFrom: requested && requested !== key ? requested : '',
    fallbackLabel: requested && requested !== key ? PROVIDERS[requested].label : '',
    icon: iconFromText(data.text),
    ...data,
    regionText: data.regionText || buildRegionText(data),
    updatedAt: new Date().toISOString()
  };
}

/** 单独测试某个数据源（不做回退），供后台「测试连接」使用。 */
async function testProvider(input, key, options = {}) {
  const provider = normalizeProvider(key) || 'uapi';
  const target = normalizeTarget(input);
  try {
    if (!target.city && !hasCoords(target)) throw new Error('缺少城市或坐标');
    const data = await PROVIDERS[provider].fetch(target, options);
    return {
      ok: true,
      source: provider,
      sourceLabel: PROVIDERS[provider].label,
      data: withSource(data, provider, '')
    };
  } catch (err) {
    return {
      ok: false,
      source: provider,
      sourceLabel: PROVIDERS[provider].label,
      error: (err && err.message) || '请求失败'
    };
  }
}

/**
 * 取天气：优先用指定数据源，失败时按 FALLBACK_ORDER 自动回退。
 * input 可以是城市名（字符串）或 { city, lat, lon }；结果按 数据源 + 位置 缓存 30 分钟。
 */
async function getWeather(input, source, options = {}) {
  const target = normalizeTarget(input);
  if (!target.city && !hasCoords(target)) throw new Error('城市不能为空');

  const requested = normalizeProvider(source) || 'uapi';
  const custom = options.custom || {};
  const positionKey = hasCoords(target)
    ? `${target.lat.toFixed(3)},${target.lon.toFixed(3)}`
    : `city:${target.city.toLowerCase()}`;
  const customKey = requested === 'custom' ? `|${custom.url || ''}|${custom.key || ''}` : '';
  const cacheKey = `${requested}|${positionKey}${customKey}`;
  const hit = cache.get(cacheKey);
  if (hit && hit.expires > Date.now()) return hit.data;

  const order = [requested, ...FALLBACK_ORDER.filter((key) => key !== requested)];
  const errors = [];
  for (const key of order) {
    try {
      if (key === 'custom' && !String(custom.url || '').trim()) {
        throw new Error('未配置自定义 API 地址');
      }
      const data = withSource(await PROVIDERS[key].fetch(target, options), key, requested);
      if (cache.size >= CACHE_MAX) cache.delete(cache.keys().next().value);
      cache.set(cacheKey, { data, expires: Date.now() + CACHE_TTL });
      return data;
    } catch (err) {
      errors.push(`${PROVIDERS[key].label}：${(err && err.message) || '请求失败'}`);
    }
  }

  throw new Error(errors.join('；'));
}

module.exports = {
  getWeather,
  testProvider,
  providerKeys,
  normalizeProvider,
  normalizeTarget,
  buildRegionText,
  iconFromText,
  wmoText,
  toNumber
};
