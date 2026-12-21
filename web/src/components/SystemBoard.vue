<template>
  <aside
    v-if="data"
    class="sys-board"
    :class="{ light: theme === 'light' }"
    aria-label="系统状态"
  >
    <div class="sb-head">
      <span class="sb-icon" aria-hidden="true">
        <svg viewBox="0 0 24 24">
          <rect x="4" y="4.5" width="16" height="11.5" rx="2.2" fill="none" stroke="currentColor" stroke-width="1.7" />
          <path d="M9 19h6M12 16v3" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" />
          <path
            d="M7.4 11.4 9.6 9l1.8 1.6 2.4-2.8 2 1.8"
            fill="none"
            stroke="currentColor"
            stroke-width="1.6"
            stroke-linecap="round"
            stroke-linejoin="round"
          />
        </svg>
      </span>
      <span class="sb-title">
        <b>系统状态</b>
        <small v-if="data.hostname" :title="`主机名：${data.hostname}`">{{ data.hostname }}</small>
      </span>
    </div>

    <div class="sb-rows">
      <div class="sb-row" title="主机运行时长">
        <span class="sb-label">运行</span>
        <b class="sb-value">{{ uptimeText }}</b>
        <span class="sb-sub"></span>
      </div>

      <div class="sb-row" :title="`CPU 使用率 / 核心数${loadText ? ` / 负载 ${loadText}` : ''}`">
        <span class="sb-label">CPU</span>
        <b class="sb-value">{{ cpuText }}</b>
        <span class="sb-sub">{{ loadText ? `${data.cpu.cores} 核 · 负载 ${loadText}` : `${data.cpu.cores} 核` }}</span>
      </div>

      <div v-if="memory" class="sb-row" title="内存占用">
        <span class="sb-label">内存</span>
        <b class="sb-value">{{ memory.percent }}%</b>
        <span class="sb-sub">{{ memory.used }} / {{ memory.total }}</span>
      </div>

      <div v-if="data.containers" class="sb-row" title="Docker 容器运行数 / 总数">
        <span class="sb-label">容器</span>
        <b class="sb-value">{{ data.containers.running }} / {{ data.containers.total }}</b>
        <span class="sb-sub">运行 / 总数</span>
      </div>
    </div>
  </aside>

  <div v-else-if="loading" class="sys-board sys-skeleton" aria-hidden="true">
    <span class="sk-line sk-title"></span>
    <span class="sk-line"></span>
    <span class="sk-line"></span>
    <span class="sk-line"></span>
  </div>
</template>

<script setup>
import { ref, computed, watch, onMounted, onUnmounted } from 'vue';
import { api } from '../api.js';

const props = defineProps({
  enabled: { type: Boolean, default: true },
  theme: { type: String, default: 'dark' }
});

const POLL_MS = 30 * 1000;
const data = ref(null);
const loading = ref(true);
let timer = null;

function gb(bytes) {
  if (typeof bytes !== 'number' || !Number.isFinite(bytes)) return '--';
  const value = bytes / 1024 ** 3;
  return `${value >= 100 ? Math.round(value) : value.toFixed(1)} GB`;
}

const uptimeText = computed(() => {
  const seconds = data.value ? data.value.uptime : 0;
  const days = Math.floor(seconds / 86400);
  const hours = Math.floor((seconds % 86400) / 3600);
  const minutes = Math.floor((seconds % 3600) / 60);
  if (days > 0) return `${days}天 ${hours}小时`;
  if (hours > 0) return `${hours}小时 ${minutes}分`;
  return `${minutes}分钟`;
});

const cpuText = computed(() => {
  const usage = data.value && data.value.cpu ? data.value.cpu.usage : null;
  return usage === null || usage === undefined ? '--' : `${usage}%`;
});

const loadText = computed(() => {
  const load = data.value && data.value.cpu && data.value.cpu.load;
  return load && load.length ? String(load[0]) : '';
});

const memory = computed(() => {
  const mem = data.value && data.value.memory;
  if (!mem || !mem.total) return null;
  return { percent: mem.percent, used: gb(mem.used), total: gb(mem.total) };
});

async function load() {
  if (!props.enabled) {
    data.value = null;
    loading.value = false;
    return;
  }
  try {
    const next = await api.systemStatus();
    data.value = next;
  } catch {
    data.value = null;
  } finally {
    loading.value = false;
  }
}

function onVisibility() {
  if (!document.hidden) load();
}

watch(
  () => props.enabled,
  (enabled) => {
    if (enabled) {
      loading.value = true;
      load();
    } else {
      data.value = null;
      loading.value = false;
    }
  }
);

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
/* 与 WeatherWidget 保持同一套方框卡片样式 */
.sys-board {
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

.sb-head {
  display: flex;
  align-items: center;
  gap: 11px;
}

.sb-icon {
  display: grid;
  place-items: center;
  flex-shrink: 0;
  width: 40px;
  height: 40px;
  border-radius: 12px;
  color: var(--accent, #38bdf8);
  background: rgba(var(--accent-rgb, 56, 189, 248), 0.12);
}

.sb-icon svg {
  width: 23px;
  height: 23px;
}

.sb-title {
  display: flex;
  flex-direction: column;
  gap: 2px;
  min-width: 0;
}

.sb-title b {
  font-size: 15px;
  font-weight: 700;
  line-height: 1.2;
  color: rgba(248, 250, 252, 0.95);
}

.sb-title small {
  overflow: hidden;
  color: rgba(226, 232, 240, 0.56);
  font-size: 11.5px;
  line-height: 1.3;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.sb-rows {
  display: flex;
  flex-direction: column;
  gap: 6px;
  margin-top: 11px;
  padding-top: 10px;
  border-top: 1px solid rgba(255, 255, 255, 0.08);
}

.sb-row {
  display: grid;
  grid-template-columns: 34px auto minmax(0, 1fr);
  align-items: baseline;
  gap: 7px;
  font-size: 11.5px;
  line-height: 1.35;
}

.sb-label {
  color: rgba(148, 163, 184, 0.72);
  font-size: 11px;
  white-space: nowrap;
}

.sb-value {
  color: rgba(248, 250, 252, 0.92);
  font-weight: 600;
  font-variant-numeric: tabular-nums;
  white-space: nowrap;
}

.sb-sub {
  overflow: hidden;
  color: rgba(226, 232, 240, 0.46);
  font-size: 10.5px;
  font-variant-numeric: tabular-nums;
  text-align: right;
  text-overflow: ellipsis;
  white-space: nowrap;
}

/* 加载骨架 */
.sys-skeleton {
  display: flex;
  flex-direction: column;
  gap: 9px;
  min-height: 140px;
}

.sk-line {
  height: 9px;
  border-radius: 5px;
  background: rgba(255, 255, 255, 0.09);
}

.sk-title {
  width: 55%;
  height: 14px;
  margin-bottom: 4px;
}

/* 浅色模式 */
.sys-board.light {
  border-color: rgba(15, 23, 42, 0.1);
  color: #0f172a;
  background: rgba(255, 255, 255, 0.76);
  box-shadow:
    inset 0 1px 0 rgba(255, 255, 255, 0.9),
    0 12px 28px -22px rgba(15, 23, 42, 0.5);
}

.sys-board.light .sb-icon {
  color: var(--accent, #0284c7);
  background: rgba(var(--accent-rgb, 56, 189, 248), 0.14);
}

.sys-board.light .sb-title b {
  color: #1e293b;
}

.sys-board.light .sb-title small,
.sys-board.light .sb-label,
.sys-board.light .sb-sub {
  color: #64748b;
}

.sys-board.light .sb-value {
  color: #1e293b;
}

.sys-board.light .sb-rows {
  border-top-color: rgba(15, 23, 42, 0.08);
}

.sys-board.light .sk-line {
  background: rgba(15, 23, 42, 0.08);
}
</style>
