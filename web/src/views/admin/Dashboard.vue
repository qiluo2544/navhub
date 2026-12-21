<template>
  <div class="dashboard">
    <div class="page-head">
      <div>
        <h2 class="panel-title">仪表盘</h2>
        <p class="panel-subtitle">导航站点概览与可用性检测</p>
      </div>
      <a class="btn ghost small" href="/" target="_blank" rel="noopener">打开导航页 ↗</a>
    </div>

    <div class="stat-grid">
      <div class="stat-card">
        <span class="stat-icon blue">
          <svg viewBox="0 0 24 24"><path d="M12 2a10 10 0 1 0 0 20 10 10 0 0 0 0-20Zm6.93 9h-3.02a15.5 15.5 0 0 0-1.1-5.02A8.02 8.02 0 0 1 18.93 11ZM12 4.04c.83 1.2 1.48 2.53 1.84 3.96h-3.68A13.9 13.9 0 0 1 12 4.04ZM4.07 13h3.02c.17 1.77.55 3.47 1.1 5.02A8.02 8.02 0 0 1 4.07 13Zm3.02-2H4.07a8.02 8.02 0 0 1 4.12-5.02A15.5 15.5 0 0 0 7.09 11ZM12 19.96a13.9 13.9 0 0 1-1.84-3.96h3.68A13.9 13.9 0 0 1 12 19.96ZM14.19 14h-4.38a13.5 13.5 0 0 1 0-4h4.38a13.5 13.5 0 0 1 0 4Zm.72 4.02c.55-1.55.93-3.25 1.1-5.02h3.02a8.02 8.02 0 0 1-4.12 5.02Z" fill="currentColor" /></svg>
        </span>
        <div>
          <div class="stat-num">{{ sites.length }}</div>
          <div class="stat-label">网站总数</div>
        </div>
      </div>

      <div class="stat-card">
        <span class="stat-icon violet">
          <svg viewBox="0 0 24 24"><path d="M3 3h7v7H3V3Zm11 0h7v7h-7V3ZM3 14h7v7H3v-7Zm11 0h7v7h-7v-7Z" fill="currentColor" /></svg>
        </span>
        <div>
          <div class="stat-num">{{ categories.length }}</div>
          <div class="stat-label">分类数量</div>
        </div>
      </div>

      <div class="stat-card">
        <span class="stat-icon green">
          <svg viewBox="0 0 24 24"><path d="M12 2a10 10 0 1 0 0 20 10 10 0 0 0 0-20Zm-1 14.5-4-4L8.4 11l2.6 2.6L16.6 8 18 9.4l-7 7.1Z" fill="currentColor" /></svg>
        </span>
        <div>
          <div class="stat-num ok">{{ okCount }}</div>
          <div class="stat-label">检测正常</div>
        </div>
      </div>

      <div class="stat-card">
        <span class="stat-icon red">
          <svg viewBox="0 0 24 24"><path d="M12 2a10 10 0 1 0 0 20 10 10 0 0 0 0-20Zm1 5v6h-2V7h2Zm0 8v2h-2v-2h2Z" fill="currentColor" /></svg>
        </span>
        <div>
          <div class="stat-num bad">{{ badCount }}</div>
          <div class="stat-label">检测异常</div>
        </div>
      </div>
    </div>

    <div class="panel-card">
      <div class="panel-header">
        <div>
          <h3>网站监控</h3>
          <p class="panel-hint">{{ lastChecked ? `最近检测：${lastChecked}` : '还没有执行过检测' }}</p>
        </div>
        <button class="btn small" :disabled="checking || !sites.length" @click="runCheck">
          {{ checking ? '检测中…' : '立即检测全部' }}
        </button>
      </div>

      <div class="table-wrap">
        <table class="table">
          <thead>
            <tr>
              <th style="width: 90px">状态</th>
              <th>网站</th>
              <th>地址</th>
              <th style="width: 72px">HTTP</th>
              <th style="width: 90px">耗时</th>
              <th style="width: 150px">检测时间</th>
            </tr>
          </thead>
          <tbody>
            <tr v-for="item in statuses" :key="item.id">
              <td>
                <span class="status">
                  <span class="dot" :class="dotClass(item.ok)"></span>
                  {{ okText(item.ok) }}
                </span>
              </td>
              <td>{{ item.name }}</td>
              <td class="url-cell">
                <a :href="item.url" target="_blank" rel="noopener noreferrer">{{ item.url }}</a>
              </td>
              <td class="mono">{{ item.code || '-' }}</td>
              <td class="mono">{{ item.latency_ms ? item.latency_ms + ' ms' : '-' }}</td>
              <td class="time-cell">{{ item.checked_at || '未检测' }}</td>
            </tr>
            <tr v-if="!statuses.length">
              <td colspan="6" class="empty-cell">暂无网站，请先在「网站管理」中添加。</td>
            </tr>
          </tbody>
        </table>
      </div>
    </div>
  </div>
</template>

<script setup>
import { ref, computed, inject, onMounted } from 'vue';
import { api } from '../../api.js';

const toast = inject('toast');
const sites = ref([]);
const categories = ref([]);
const statuses = ref([]);
const checking = ref(false);

const okCount = computed(() => statuses.value.filter((s) => s.ok === 1).length);
const badCount = computed(() => statuses.value.filter((s) => s.ok === 0).length);
const lastChecked = computed(() =>
  statuses.value
    .map((s) => s.checked_at)
    .filter(Boolean)
    .sort()
    .pop() || ''
);

function dotClass(ok) {
  if (ok === 1) return 'ok';
  if (ok === 0) return 'bad';
  return 'unknown';
}

function okText(ok) {
  if (ok === 1) return '正常';
  if (ok === 0) return '异常';
  return '未检测';
}

async function load() {
  try {
    [sites.value, categories.value, statuses.value] = await Promise.all([
      api.sites(),
      api.categories(),
      api.monitorStatus()
    ]);
  } catch (err) {
    toast(err.message, 'error');
  }
}

async function runCheck() {
  checking.value = true;
  try {
    statuses.value = await api.monitorCheck();
    toast('检测完成');
  } catch (err) {
    toast(err.message, 'error');
  } finally {
    checking.value = false;
  }
}

onMounted(load);
</script>

<style scoped>
.page-head {
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  gap: 16px;
  margin-bottom: 22px;
}

.panel-title {
  font-size: 22px;
  font-weight: 650;
  letter-spacing: 0.01em;
}

.panel-subtitle {
  margin-top: 6px;
  color: var(--text-dim);
  font-size: 12.5px;
}

.stat-grid {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(170px, 1fr));
  gap: 14px;
  margin-bottom: 20px;
}

.stat-card {
  display: flex;
  align-items: center;
  gap: 14px;
  padding: 18px;
  border: 1px solid var(--border);
  border-radius: var(--radius);
  background: linear-gradient(145deg, rgba(20, 34, 58, 0.7), rgba(11, 19, 34, 0.75));
  box-shadow: inset 0 1px 0 rgba(255, 255, 255, 0.035);
}

.stat-icon {
  display: grid;
  place-items: center;
  width: 42px;
  height: 42px;
  flex-shrink: 0;
  border-radius: 12px;
}

.stat-icon svg {
  width: 21px;
  height: 21px;
}

.stat-icon.blue {
  color: #7dd3fc;
  background: rgba(56, 189, 248, 0.12);
}

.stat-icon.violet {
  color: #c4b5fd;
  background: rgba(139, 92, 246, 0.12);
}

.stat-icon.green {
  color: #86efac;
  background: rgba(74, 222, 128, 0.1);
}

.stat-icon.red {
  color: #fca5a5;
  background: rgba(248, 113, 113, 0.1);
}

.stat-num {
  color: var(--text);
  font-size: 26px;
  font-weight: 650;
  line-height: 1;
  font-variant-numeric: tabular-nums;
}

.stat-num.ok {
  color: var(--success);
}

.stat-num.bad {
  color: var(--danger);
}

.stat-label {
  margin-top: 6px;
  color: var(--text-dim);
  font-size: 12px;
}

.panel-card {
  padding: 20px;
  border: 1px solid var(--border);
  border-radius: var(--radius);
  background: var(--panel);
}

.panel-header {
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  gap: 12px;
  margin-bottom: 14px;
}

.panel-header h3 {
  font-size: 15px;
  font-weight: 600;
}

.panel-hint {
  margin-top: 5px;
  color: var(--text-dim);
  font-size: 11.5px;
}

.table-wrap {
  overflow-x: auto;
}

.status {
  display: inline-flex;
  align-items: center;
  gap: 7px;
  white-space: nowrap;
}

.dot {
  width: 8px;
  height: 8px;
  border-radius: 50%;
}

.dot.ok {
  background: var(--success);
  box-shadow: 0 0 8px rgba(74, 222, 128, 0.55);
}

.dot.bad {
  background: var(--danger);
  box-shadow: 0 0 8px rgba(248, 113, 113, 0.45);
}

.dot.unknown {
  background: var(--text-dim);
}

.url-cell {
  max-width: 300px;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.url-cell a {
  color: var(--text-dim);
  font-size: 12.5px;
}

.url-cell a:hover {
  color: var(--primary);
}

.mono {
  color: var(--text-dim);
  font-variant-numeric: tabular-nums;
  font-size: 12.5px;
}

.time-cell {
  color: var(--text-dim);
  font-size: 12px;
  white-space: nowrap;
}

.empty-cell {
  padding: 36px 0 !important;
  color: var(--text-dim);
  text-align: center !important;
}

@media (max-width: 640px) {
  .page-head {
    flex-direction: column;
  }

  .stat-grid {
    grid-template-columns: repeat(2, minmax(0, 1fr));
    gap: 10px;
  }

  .stat-card {
    padding: 14px;
  }

  .stat-icon {
    width: 36px;
    height: 36px;
    border-radius: 10px;
  }

  .stat-icon svg {
    width: 18px;
    height: 18px;
  }

  .stat-num {
    font-size: 22px;
  }

  .panel-card {
    padding: 14px;
  }
}
</style>
