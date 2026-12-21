<template>
  <div v-if="data" class="weather" :class="{ light: theme === 'light' }" :title="tooltip">
    <div class="w-head">
      <WeatherIcon :name="data.icon" :size="34" class="w-main-icon" />
      <div class="w-temp">
        <span class="w-value">{{ degree(data.temperature) }}</span>
        <span class="w-city" :title="locationLabel">{{ locationLabel }}</span>
      </div>
    </div>

    <div class="w-line">
      <span class="w-text">{{ data.text || '—' }}</span>
      <span v-if="hasRange" class="w-range">{{ degree(data.high) }} / {{ degree(data.low) }}</span>
    </div>

    <div v-if="metaItems.length" class="w-meta">
      <span v-for="item in metaItems" :key="item">{{ item }}</span>
    </div>

    <ul v-if="data.daily && data.daily.length" class="w-days">
      <li v-for="day in data.daily" :key="day.date || day.label">
        <span class="w-day">{{ day.label || day.weekday }}</span>
        <WeatherIcon :name="day.icon" :size="16" />
        <span class="w-day-text">{{ day.text || '—' }}</span>
        <span class="w-day-temp">{{ degree(day.high) }} / {{ degree(day.low) }}</span>
      </li>
    </ul>

    <div class="w-foot">
      <span class="w-source">{{ data.sourceLabel || '天气' }}</span>
      <span v-if="data.fallbackFrom" class="w-fallback" :title="`${data.fallbackLabel} 不可用，已自动回退`">
        已回退
      </span>
      <span v-if="updatedText" class="w-updated">{{ updatedText }} 更新</span>
    </div>
  </div>

  <div v-else-if="loading" class="weather weather-skeleton" :class="{ light: theme === 'light' }" aria-hidden="true">
    <div class="w-head">
      <WeatherIcon name="unknown" :size="34" class="w-main-icon" />
      <div class="w-temp">
        <span class="w-value">--°</span>
        <span class="w-city">{{ city || '—' }}</span>
      </div>
    </div>
  </div>
</template>

<script setup>
import { ref, computed, watch, onUnmounted } from 'vue';
import { api } from '../api.js';
import WeatherIcon from './WeatherIcon.vue';

const props = defineProps({
  city: { type: String, default: '' },
  theme: { type: String, default: 'dark' }
});

const REFRESH_MS = 30 * 60 * 1000;

const data = ref(null);
const loading = ref(false);
let timer = null;
let loadToken = 0;

const degree = (value) => (value === null || value === undefined ? '--°' : `${value}°`);

const hasRange = computed(
  () => data.value && (data.value.high !== null || data.value.low !== null) &&
    (data.value.high !== undefined || data.value.low !== undefined)
);

const locationLabel = computed(() => {
  const d = data.value;
  if (!d) return '';
  return d.regionText || [d.province, d.city, d.district].filter(Boolean).join(' · ') || d.city || '';
});

const metaItems = computed(() => {
  const d = data.value;
  if (!d) return [];
  const items = [];
  if (d.feelsLike !== null && d.feelsLike !== undefined) items.push(`体感 ${d.feelsLike}°`);
  if (d.humidity !== null && d.humidity !== undefined) items.push(`湿度 ${d.humidity}%`);
  if (d.windText) items.push(d.windText);
  if (d.aqiText || (d.aqi !== null && d.aqi !== undefined && d.aqi > 0)) {
    items.push(`空气 ${d.aqiText || d.aqi}`);
  }
  return items;
});

const updatedText = computed(() => {
  if (!data.value) return '';
  const date = new Date(data.value.updatedAt);
  return Number.isNaN(date.getTime())
    ? ''
    : new Intl.DateTimeFormat('zh-CN', { hour: '2-digit', minute: '2-digit' }).format(date);
});

const tooltip = computed(() => {
  const d = data.value;
  if (!d) return '';
  const parts = [locationLabel.value || d.city];
  if (d.text) parts.push(d.text);
  if (d.tip) parts.push(d.tip);
  return parts.filter(Boolean).join(' · ');
});

async function load() {
  const token = ++loadToken;
  const city = String(props.city || '').trim();
  if (!city) {
    data.value = null;
    loading.value = false;
    return;
  }
  loading.value = true;
  try {
    const next = await api.weather({ city });
    if (token !== loadToken) return;
    data.value = next;
  } catch {
    if (token !== loadToken) return;
    // 天气服务不可达时静默隐藏，不影响导航页主体
    data.value = null;
  } finally {
    if (token === loadToken) loading.value = false;
  }
}

function schedule() {
  window.clearInterval(timer);
  timer = window.setInterval(() => load(), REFRESH_MS);
}

watch(
  () => props.city,
  () => {
    load();
    schedule();
  },
  { immediate: true }
);

onUnmounted(() => {
  loadToken += 1;
  window.clearInterval(timer);
});
</script>

<style scoped>
.weather {
  width: 100%;
  padding: 14px 16px 12px;
  border: 1px solid rgba(255, 255, 255, 0.1);
  border-radius: 16px;
  color: rgba(248, 250, 252, 0.92);
  background: rgba(15, 23, 42, 0.55);
  backdrop-filter: blur(16px) saturate(1.1);
  box-shadow: inset 0 1px 0 rgba(255, 255, 255, 0.05);
  text-align: left;
}

.weather-skeleton {
  opacity: 0.55;
}

.w-head {
  display: flex;
  align-items: center;
  gap: 12px;
}

.w-main-icon {
  flex-shrink: 0;
  color: var(--accent, #38bdf8);
}

.w-temp {
  display: flex;
  flex-direction: column;
  gap: 2px;
  min-width: 0;
  flex: 1;
}

.w-value {
  font-size: 28px;
  font-weight: 700;
  line-height: 1.05;
  font-variant-numeric: tabular-nums;
}

.w-city {
  overflow: hidden;
  color: rgba(226, 232, 240, 0.66);
  font-size: 11.5px;
  line-height: 1.35;
  display: -webkit-box;
  -webkit-line-clamp: 2;
  -webkit-box-orient: vertical;
  word-break: break-word;
}

.w-line {
  display: flex;
  align-items: baseline;
  gap: 8px;
  margin-top: 10px;
  font-size: 12.5px;
}

.w-text {
  color: rgba(248, 250, 252, 0.88);
  font-weight: 600;
}

.w-range {
  color: rgba(226, 232, 240, 0.6);
  font-variant-numeric: tabular-nums;
}

.w-meta {
  display: flex;
  flex-wrap: wrap;
  gap: 3px 10px;
  margin-top: 6px;
  color: rgba(226, 232, 240, 0.5);
  font-size: 11px;
}

.w-meta span {
  white-space: nowrap;
}

.w-days {
  display: flex;
  flex-direction: column;
  gap: 6px;
  margin-top: 10px;
  padding-top: 10px;
  border-top: 1px solid rgba(255, 255, 255, 0.08);
  list-style: none;
}

.w-days li {
  display: flex;
  align-items: center;
  gap: 7px;
  color: rgba(226, 232, 240, 0.66);
  font-size: 11.5px;
}

.w-day {
  flex-shrink: 0;
  width: 30px;
  color: rgba(248, 250, 252, 0.82);
}

.w-day-text {
  overflow: hidden;
  flex: 1;
  min-width: 0;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.w-day-temp {
  flex-shrink: 0;
  font-variant-numeric: tabular-nums;
}

.w-foot {
  display: flex;
  align-items: center;
  gap: 6px;
  margin-top: 10px;
  color: rgba(226, 232, 240, 0.34);
  font-size: 10.5px;
}

.w-source {
  padding: 1px 6px;
  border: 1px solid rgba(255, 255, 255, 0.1);
  border-radius: 999px;
  white-space: nowrap;
}

.w-fallback {
  padding: 1px 6px;
  border: 1px solid rgba(250, 204, 21, 0.35);
  border-radius: 999px;
  color: rgba(250, 204, 21, 0.8);
  white-space: nowrap;
}

.w-updated {
  margin-left: auto;
  white-space: nowrap;
}

/* 浅色模式 */
.weather.light {
  border-color: rgba(15, 23, 42, 0.1);
  color: #0f172a;
  background: rgba(255, 255, 255, 0.76);
  box-shadow:
    inset 0 1px 0 rgba(255, 255, 255, 0.9),
    0 12px 28px -22px rgba(15, 23, 42, 0.5);
}

.weather.light .w-city,
.weather.light .w-range,
.weather.light .w-meta,
.weather.light .w-days li {
  color: #64748b;
}

.weather.light .w-text,
.weather.light .w-day {
  color: #1e293b;
}

.weather.light .w-days {
  border-top-color: rgba(15, 23, 42, 0.08);
}

.weather.light .w-foot {
  color: #64748b;
}

.weather.light .w-source {
  border-color: rgba(15, 23, 42, 0.12);
}
</style>
