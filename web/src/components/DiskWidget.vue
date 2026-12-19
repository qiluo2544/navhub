<template>
  <aside v-if="disks.length" class="disk-widget" :class="{ light: theme === 'light' }" aria-label="磁盘使用">
    <div class="dw-head">
      <span class="dw-icon" aria-hidden="true">
        <svg viewBox="0 0 24 24">
          <rect x="3.5" y="5" width="17" height="14" rx="2.4" fill="none" stroke="currentColor" stroke-width="1.7" />
          <path d="M3.5 14h17" fill="none" stroke="currentColor" stroke-width="1.6" />
          <circle cx="7.2" cy="16.2" r="0.9" fill="currentColor" />
          <circle cx="10" cy="16.2" r="0.9" fill="currentColor" />
          <path d="M14 9.2h3.5" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" />
        </svg>
      </span>
      <span class="dw-title">
        <b>磁盘</b>
        <small>{{ disks.length }} 个磁盘</small>
      </span>
    </div>

    <ul class="dw-list">
      <li v-for="disk in disks" :key="disk.mount" class="dw-item" :title="diskTitle(disk)">
        <div class="dw-row">
          <span class="dw-name">{{ diskName(disk) }}</span>
          <span class="dw-pct" :class="levelClass(disk.percent)">{{ disk.percent }}%</span>
        </div>
        <div
          class="dw-bar"
          role="progressbar"
          :aria-valuenow="disk.percent"
          aria-valuemin="0"
          aria-valuemax="100"
          :aria-label="`${diskName(disk)} 使用率 ${disk.percent}%`"
        >
          <span
            class="dw-fill"
            :class="levelClass(disk.percent)"
            :style="{ width: `${Math.min(100, Math.max(0, disk.percent))}%` }"
          ></span>
        </div>
        <div class="dw-meta">
          <span>{{ sizeText(disk.used) }} / {{ sizeText(disk.total) }}</span>
          <span>可用 {{ sizeText(disk.free) }}</span>
        </div>
      </li>
    </ul>
  </aside>

  <div v-else-if="loading" class="disk-widget dw-skeleton" :class="{ light: theme === 'light' }" aria-hidden="true">
    <span class="sk-line sk-title"></span>
    <span class="sk-line"></span>
    <span class="sk-line"></span>
  </div>
</template>

<script setup>
import { ref, onMounted, onUnmounted } from 'vue';
import { api } from '../api.js';

const props = defineProps({
  theme: { type: String, default: 'dark' }
});

const POLL_MS = 60 * 1000;
const disks = ref([]);
const loading = ref(true);
let timer = null;

function sizeText(bytes) {
  if (typeof bytes !== 'number' || !Number.isFinite(bytes)) return '--';
  const gb = bytes / 1024 ** 3;
  if (gb >= 1024) return `${(gb / 1024).toFixed(2)} TB`;
  if (gb >= 100) return `${Math.round(gb)} GB`;
  if (gb >= 1) return `${gb.toFixed(1)} GB`;
  return `${Math.round(bytes / 1024 ** 2)} MB`;
}

function diskName(disk) {
  if (disk.label === '系统盘') return `系统盘 (${disk.mount})`;
  if (disk.label) return disk.label;
  return disk.mount || disk.device || '磁盘';
}

function diskTitle(disk) {
  return [disk.device, disk.mount, disk.fstype].filter(Boolean).join(' · ');
}

function levelClass(percent) {
  if (percent >= 92) return 'danger';
  if (percent >= 80) return 'warn';
  return '';
}

async function load() {
  try {
    const res = await api.disks();
    disks.value = Array.isArray(res && res.disks) ? res.disks : [];
  } catch {
    disks.value = [];
  } finally {
    loading.value = false;
  }
}

function onVisibility() {
  if (!document.hidden) load();
}

onMounted(() => {
  load();
  timer = window.setInterval(() => {
    if (!document.hidden) load();
  }, POLL_MS);
  document.addEventListener('visibilitychange', onVisibility);
});

onUnmounted(() => {
  window.clearInterval(timer);
  document.removeEventListener('visibilitychange', onVisibility);
});
</script>

<style scoped>
/* 与 WeatherWidget / SystemBoard 同一套方框卡片样式 */
.disk-widget {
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

.dw-head {
  display: flex;
  align-items: center;
  gap: 11px;
}

.dw-icon {
  display: grid;
  place-items: center;
  flex-shrink: 0;
  width: 40px;
  height: 40px;
  border-radius: 12px;
  color: var(--accent, #38bdf8);
  background: rgba(var(--accent-rgb, 56, 189, 248), 0.12);
}

.dw-icon svg {
  width: 23px;
  height: 23px;
}

.dw-title {
  display: flex;
  flex-direction: column;
  gap: 2px;
  min-width: 0;
}

.dw-title b {
  font-size: 15px;
  font-weight: 700;
  line-height: 1.2;
  color: rgba(248, 250, 252, 0.95);
}

.dw-title small {
  color: rgba(226, 232, 240, 0.56);
  font-size: 11.5px;
  line-height: 1.3;
}

.dw-list {
  display: flex;
  flex-direction: column;
  gap: 10px;
  margin-top: 11px;
  padding-top: 10px;
  border-top: 1px solid rgba(255, 255, 255, 0.08);
  list-style: none;
}

.dw-item {
  min-width: 0;
}

.dw-row {
  display: flex;
  align-items: baseline;
  justify-content: space-between;
  gap: 8px;
  font-size: 11.5px;
  line-height: 1.35;
}

.dw-name {
  overflow: hidden;
  color: rgba(248, 250, 252, 0.88);
  font-weight: 600;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.dw-pct {
  flex-shrink: 0;
  color: rgba(248, 250, 252, 0.88);
  font-weight: 600;
  font-variant-numeric: tabular-nums;
}

.dw-pct.warn {
  color: #fbbf24;
}

.dw-pct.danger {
  color: #f87171;
}

.dw-bar {
  position: relative;
  height: 6px;
  margin-top: 5px;
  overflow: hidden;
  border-radius: 999px;
  background: rgba(255, 255, 255, 0.09);
}

.dw-fill {
  display: block;
  height: 100%;
  min-width: 2px;
  border-radius: inherit;
  background: linear-gradient(90deg, rgba(var(--accent-rgb, 56, 189, 248), 0.75), var(--accent, #38bdf8));
  transition: width 0.4s ease;
}

.dw-fill.warn {
  background: linear-gradient(90deg, #f59e0b, #fbbf24);
}

.dw-fill.danger {
  background: linear-gradient(90deg, #ef4444, #f87171);
}

.dw-meta {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 6px;
  margin-top: 4px;
  color: rgba(226, 232, 240, 0.46);
  font-size: 10px;
  font-variant-numeric: tabular-nums;
  white-space: nowrap;
}

.dw-skeleton {
  display: flex;
  flex-direction: column;
  gap: 9px;
  min-height: 120px;
}

.sk-line {
  height: 9px;
  border-radius: 5px;
  background: rgba(255, 255, 255, 0.09);
}

.sk-title {
  width: 45%;
  height: 14px;
  margin-bottom: 4px;
}

/* 浅色模式 */
.disk-widget.light {
  border-color: rgba(15, 23, 42, 0.1);
  color: #0f172a;
  background: rgba(255, 255, 255, 0.76);
  box-shadow:
    inset 0 1px 0 rgba(255, 255, 255, 0.9),
    0 12px 28px -22px rgba(15, 23, 42, 0.5);
}

.disk-widget.light .dw-icon {
  color: var(--accent, #0284c7);
  background: rgba(var(--accent-rgb, 56, 189, 248), 0.14);
}

.disk-widget.light .dw-title b,
.disk-widget.light .dw-name,
.disk-widget.light .dw-pct {
  color: #1e293b;
}

.disk-widget.light .dw-pct.warn {
  color: #b45309;
}

.disk-widget.light .dw-pct.danger {
  color: #b91c1c;
}

.disk-widget.light .dw-title small,
.disk-widget.light .dw-meta {
  color: #64748b;
}

.disk-widget.light .dw-list {
  border-top-color: rgba(15, 23, 42, 0.08);
}

.disk-widget.light .dw-bar {
  background: rgba(15, 23, 42, 0.08);
}

.disk-widget.light .sk-line {
  background: rgba(15, 23, 42, 0.08);
}
</style>
