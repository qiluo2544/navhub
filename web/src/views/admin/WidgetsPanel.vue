<template>
  <div>
    <div class="page-head">
      <div>
        <h2 class="panel-title">小组件</h2>
        <p class="panel-subtitle">每个小组件可独立开启或关闭；首页右侧按上下顺序叠放，可直接拖动卡片调整顺序</p>
      </div>
    </div>

    <div class="widgets-layout">
      <div class="main-col">
        <!-- 天气组件 -->
        <div class="panel-card">
          <div class="card-head">
            <h3 class="card-title">
              <span class="card-icon" aria-hidden="true">
                <svg viewBox="0 0 24 24">
                  <path
                    d="M7 18.5h10.5a4 4 0 0 0 .5-7.97A6 6 0 0 0 6.3 9.2 4.6 4.6 0 0 0 7 18.5Z"
                    fill="none"
                    stroke="currentColor"
                    stroke-width="1.7"
                    stroke-linejoin="round"
                  />
                </svg>
              </span>
              天气组件
            </h3>
            <label class="toggle">
              <input v-model="form.weatherEnabled" type="checkbox" />
              <span class="toggle-track"></span>
              <span class="toggle-text">{{ form.weatherEnabled ? '已开启' : '已关闭' }}</span>
            </label>
          </div>

          <div class="field">
            <label>城市</label>
            <input
              v-model.trim="form.weatherCity"
              class="input"
              type="text"
              maxlength="30"
              placeholder="如：杭州 / 北京 / Tokyo"
            />
            <p class="field-hint">显示天气组件使用的城市；留空则不显示天气组件。</p>
          </div>

          <div class="field">
            <label>数据源</label>
            <div class="source-list">
              <label
                v-for="item in sources"
                :key="item.key"
                class="source-item"
                :class="{ active: form.weatherApi === item.key }"
              >
                <input v-model="form.weatherApi" type="radio" :value="item.key" />
                <span class="source-body">
                  <span class="source-name">
                    {{ item.label }}
                    <em v-if="item.badge">{{ item.badge }}</em>
                  </span>
                  <span class="source-desc">{{ item.desc }}</span>
                </span>
              </label>
            </div>
            <p class="field-hint">
              选中的数据源不可用时会自动回退到其它可用源，首页会标注实际使用的数据源。
            </p>
          </div>

          <div v-if="form.weatherApi === 'custom'" class="custom-box">
            <div class="field">
              <label>自定义 API 地址模板</label>
              <input
                v-model.trim="form.weatherCustomUrl"
                class="input"
                type="text"
                maxlength="300"
                placeholder="https://api.example.com/weather?lat={lat}&lon={lon}&city={city}&key={key}"
                spellcheck="false"
              />
              <p class="field-hint">
                支持占位符 <code>{city}</code> <code>{lat}</code> <code>{lon}</code> <code>{key}</code>（会自动 URL 编码）。
                接口返回 JSON，可识别 <code>city / province / district / weather / temperature / humidity / wind / high / low / daily</code> 等常见字段，也兼容 UAPI 风格的 <code>forecast</code> 数组。
              </p>
            </div>
            <div class="field">
              <label>API Key（可选）</label>
              <input
                v-model.trim="form.weatherCustomKey"
                class="input"
                type="password"
                maxlength="200"
                autocomplete="new-password"
                placeholder="地址中用了 {key} 会替换到这里；否则通过 Authorization / X-API-Key 请求头发送"
                spellcheck="false"
              />
            </div>
          </div>

          <div class="field-actions">
            <button class="btn save-btn" :disabled="weatherSaving" @click="saveWeather">
              {{ weatherSaving ? '保存中…' : '保存天气设置' }}
            </button>
            <button class="btn ghost" :disabled="testing" @click="testAll">
              {{ testing ? '测试中…' : '测试全部数据源' }}
            </button>
          </div>
        </div>

        <!-- 系统状态板 -->
        <div class="panel-card">
          <div class="card-head">
            <h3 class="card-title">
              <span class="card-icon" aria-hidden="true">
                <svg viewBox="0 0 24 24">
                  <rect x="3.5" y="4.5" width="17" height="12" rx="2" fill="none" stroke="currentColor" stroke-width="1.7" />
                  <path d="M9 20h6M12 16.5V20" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" />
                  <path d="M7 11.5l2.2-2.4 1.8 1.6 2.4-2.8" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" />
                </svg>
              </span>
              系统状态板
            </h3>
            <label class="toggle">
              <input v-model="form.systemBoard" type="checkbox" />
              <span class="toggle-track"></span>
              <span class="toggle-text">{{ form.systemBoard ? '已开启' : '已关闭' }}</span>
            </label>
          </div>

          <p class="hint">
            显示主机运行时长、CPU、内存与 Docker 容器数；不展示 IP 地址，无 Docker 时自动隐藏容器项，数据每 30 秒刷新。
          </p>

          <button class="btn save-btn" :disabled="boardSaving" @click="saveBoard">
            {{ boardSaving ? '保存中…' : '保存状态板设置' }}
          </button>
        </div>

        <!-- 磁盘 -->
        <div class="panel-card">
          <div class="card-head">
            <h3 class="card-title">
              <span class="card-icon" aria-hidden="true">
                <svg viewBox="0 0 24 24">
                  <rect x="3.5" y="5" width="17" height="14" rx="2.4" fill="none" stroke="currentColor" stroke-width="1.7" />
                  <path d="M3.5 14h17" fill="none" stroke="currentColor" stroke-width="1.6" />
                  <circle cx="7.2" cy="16.2" r="0.9" fill="currentColor" />
                  <circle cx="10" cy="16.2" r="0.9" fill="currentColor" />
                </svg>
              </span>
              磁盘
            </h3>
            <label class="toggle">
              <input v-model="form.diskEnabled" type="checkbox" />
              <span class="toggle-track"></span>
              <span class="toggle-text">{{ form.diskEnabled ? '已开启' : '已关闭' }}</span>
            </label>
          </div>

          <p class="hint">
            展示全部磁盘的容量使用情况，以进度条呈现各磁盘占比；数据每 60 秒刷新。容器部署需在 compose 中只读挂载宿主机根目录到 /host。
          </p>

          <button class="btn save-btn" :disabled="diskSaving" @click="saveDisk">
            {{ diskSaving ? '保存中…' : '保存磁盘设置' }}
          </button>
        </div>
      </div>

      <div class="panel-card">
        <h3 class="card-title">数据源测试</h3>
        <p class="hint">用当前填写的城市逐个请求数据源（自定义 API 使用当前表单里的地址与 Key），确认在你的网络环境下是否可用。</p>

        <p v-if="!results.length" class="empty">还没有测试结果，点击「测试全部数据源」。</p>

        <ul v-else class="result-list">
          <li v-for="item in results" :key="item.source" :class="item.ok ? 'ok' : 'fail'">
            <div class="result-head">
              <span class="result-name">{{ item.sourceLabel }}</span>
              <span class="result-state">{{ item.ok ? '可用' : '不可用' }}</span>
            </div>
            <p v-if="item.ok && item.data" class="result-body">
              {{ item.data.regionText || item.data.city }} · {{ item.data.text || '—' }} {{ degree(item.data.temperature) }}
              <template v-if="item.data.high !== null || item.data.low !== null">
                （最高 {{ degree(item.data.high) }} / 最低 {{ degree(item.data.low) }}）
              </template>
            </p>
            <p v-else class="result-error">{{ item.error }}</p>
          </li>
        </ul>
      </div>
    </div>
  </div>
</template>

<script setup>
import { ref, inject, onMounted } from 'vue';
import { api } from '../../api.js';

const toast = inject('toast');

const sources = [
  {
    key: 'uapi',
    label: 'UAPI',
    badge: '推荐',
    desc: 'uapis.cn 公共接口，免 Key；支持城市名或经纬度，经纬度查询可返回区级行政区。'
  },
  {
    key: 'open-meteo',
    label: 'Open-Meteo',
    badge: '',
    desc: '免 Key，全球覆盖；支持城市名或经纬度，同名地点按行政级别与人口自动优选。'
  },
  {
    key: 'custom',
    label: '自定义 API',
    badge: '',
    desc: '填写自己的天气接口地址与可选 Key，返回 JSON 由服务端自动归一化。'
  }
];

const form = ref({
  weatherEnabled: true,
  weatherCity: '',
  weatherApi: 'uapi',
  weatherCustomUrl: '',
  weatherCustomKey: '',
  systemBoard: true,
  diskEnabled: true
});
const weatherSaving = ref(false);
const boardSaving = ref(false);
const diskSaving = ref(false);
const testing = ref(false);
const results = ref([]);

const degree = (value) => (value === null || value === undefined ? '--°' : `${value}°`);

async function load() {
  try {
    const data = await api.settings();
    form.value = {
      weatherEnabled: data.weatherEnabled !== '0',
      weatherCity: data.weatherCity || '',
      weatherApi: data.weatherApi || 'uapi',
      weatherCustomUrl: data.weatherCustomUrl || '',
      weatherCustomKey: data.weatherCustomKey || '',
      systemBoard: data.systemBoard !== '0',
      diskEnabled: data.diskEnabled !== '0'
    };
  } catch (err) {
    toast(err.message, 'error');
  }
}

async function saveWeather() {
  if (form.value.weatherApi === 'custom' && !form.value.weatherCustomUrl.trim()) {
    toast('请填写自定义 API 地址模板', 'error');
    return;
  }
  weatherSaving.value = true;
  try {
    await api.saveSettings({
      weatherEnabled: form.value.weatherEnabled,
      weatherCity: form.value.weatherCity,
      weatherApi: form.value.weatherApi,
      weatherCustomUrl: form.value.weatherCustomUrl,
      weatherCustomKey: form.value.weatherCustomKey
    });
    toast('天气设置已保存');
  } catch (err) {
    toast(err.message, 'error');
  } finally {
    weatherSaving.value = false;
  }
}

async function saveBoard() {
  boardSaving.value = true;
  try {
    await api.saveSettings({ systemBoard: form.value.systemBoard });
    toast('状态板设置已保存');
  } catch (err) {
    toast(err.message, 'error');
  } finally {
    boardSaving.value = false;
  }
}

async function saveDisk() {
  diskSaving.value = true;
  try {
    await api.saveSettings({ diskEnabled: form.value.diskEnabled });
    toast('磁盘设置已保存');
  } catch (err) {
    toast(err.message, 'error');
  } finally {
    diskSaving.value = false;
  }
}

async function testAll() {
  if (!form.value.weatherCity && form.value.weatherApi !== 'custom') {
    toast('请先填写城市', 'error');
    return;
  }
  if (form.value.weatherApi === 'custom' && !form.value.weatherCustomUrl.trim()) {
    toast('请先填写自定义 API 地址模板', 'error');
    return;
  }
  testing.value = true;
  try {
    const res = await api.weatherTest(form.value.weatherCity, undefined, {
      customUrl: form.value.weatherCustomUrl,
      customKey: form.value.weatherCustomKey
    });
    results.value = res.results || [];
    const ok = results.value.filter((item) => item.ok).length;
    toast(`测试完成：${ok} / ${results.value.length} 个数据源可用`, ok ? 'success' : 'error');
  } catch (err) {
    toast(err.message, 'error');
  } finally {
    testing.value = false;
  }
}

onMounted(load);
</script>

<style scoped>
.page-head {
  margin-bottom: 20px;
}

.panel-title {
  font-size: 22px;
  font-weight: 650;
}

.panel-subtitle {
  margin-top: 6px;
  color: var(--text-dim);
  font-size: 12.5px;
}

.widgets-layout {
  display: grid;
  grid-template-columns: minmax(0, 1.15fr) minmax(300px, 0.85fr);
  gap: 16px;
  align-items: start;
}

.main-col {
  display: flex;
  flex-direction: column;
  gap: 16px;
}

.panel-card {
  padding: 20px;
  border: 1px solid var(--border);
  border-radius: var(--radius);
  background: var(--panel);
}

.card-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  margin-bottom: 16px;
}

.card-title {
  display: flex;
  align-items: center;
  gap: 8px;
  margin-bottom: 0;
  font-size: 15px;
  font-weight: 600;
}

.card-head > .card-title {
  margin-bottom: 0;
}

.panel-card > .card-title {
  margin-bottom: 16px;
}

.card-icon {
  display: grid;
  place-items: center;
  width: 26px;
  height: 26px;
  border: 1px solid rgba(var(--primary-rgb), 0.3);
  border-radius: 8px;
  color: var(--primary);
  background: rgba(var(--primary-rgb), 0.1);
}

.card-icon svg {
  width: 16px;
  height: 16px;
}

.field-hint {
  margin-top: 6px;
  color: #61728c;
  font-size: 11px;
  line-height: 1.55;
}

.field-hint code {
  padding: 1px 4px;
  border-radius: 4px;
  background: rgba(255, 255, 255, 0.07);
  font-family: Consolas, monospace;
  font-size: 10.5px;
}

.source-list {
  display: flex;
  flex-direction: column;
  gap: 8px;
}

.source-item {
  display: flex;
  align-items: flex-start;
  gap: 10px;
  padding: 11px 12px;
  border: 1px solid var(--border);
  border-radius: 10px;
  background: var(--panel-2);
  cursor: pointer;
  transition: border-color 0.15s ease, background 0.15s ease;
}

.source-item:hover {
  border-color: var(--border-strong);
}

.source-item.active {
  border-color: rgba(var(--primary-rgb), 0.55);
  background: rgba(var(--primary-rgb), 0.07);
}

.source-item input {
  margin-top: 3px;
  accent-color: var(--primary);
}

.source-body {
  display: flex;
  flex-direction: column;
  gap: 4px;
  min-width: 0;
}

.source-name {
  display: flex;
  align-items: center;
  gap: 7px;
  font-size: 13.5px;
  font-weight: 600;
}

.source-name em {
  padding: 1px 7px;
  border-radius: 999px;
  color: #04111f;
  background: var(--primary);
  font-size: 10.5px;
  font-style: normal;
  font-weight: 600;
}

.source-desc {
  color: var(--text-dim);
  font-size: 12px;
  line-height: 1.5;
}

.custom-box {
  display: flex;
  flex-direction: column;
  gap: 12px;
  margin-bottom: 16px;
  padding: 12px 13px;
  border: 1px dashed var(--border-strong);
  border-radius: 10px;
  background: var(--panel-2);
}

.custom-box .field {
  margin-bottom: 0;
}

.field-actions {
  display: flex;
  gap: 9px;
  flex-wrap: wrap;
}

.save-btn {
  min-width: 132px;
}

.toggle {
  display: inline-flex;
  align-items: center;
  gap: 7px;
  flex-shrink: 0;
  color: var(--text-dim);
  font-size: 12px;
  cursor: pointer;
  user-select: none;
}

.toggle input {
  position: absolute;
  width: 1px;
  height: 1px;
  opacity: 0;
  pointer-events: none;
}

.toggle-track {
  position: relative;
  width: 34px;
  height: 20px;
  border: 1px solid var(--border-strong);
  border-radius: 999px;
  background: rgba(255, 255, 255, 0.08);
  transition: background 0.18s ease, border-color 0.18s ease;
}

.toggle-track::after {
  content: '';
  position: absolute;
  top: 2px;
  left: 2px;
  width: 14px;
  height: 14px;
  border-radius: 50%;
  background: #94a3b8;
  transition: left 0.18s ease, background 0.18s ease;
}

.toggle input:checked + .toggle-track {
  border-color: rgba(var(--primary-rgb), 0.65);
  background: rgba(var(--primary-rgb), 0.24);
}

.toggle input:checked + .toggle-track::after {
  left: 16px;
  background: var(--primary);
}

.toggle input:focus-visible + .toggle-track {
  outline: 2px solid rgba(var(--primary-rgb), 0.5);
  outline-offset: 2px;
}

.checkbox-label {
  display: flex;
  align-items: center;
  gap: 8px;
  margin: 2px 0 8px;
  color: var(--text);
  font-size: 13px;
  cursor: pointer;
}

.checkbox-label input {
  width: 16px;
  height: 16px;
  accent-color: var(--primary);
}

.hint {
  margin-bottom: 14px;
  color: var(--text-dim);
  font-size: 12px;
  line-height: 1.6;
}

.empty {
  padding: 26px 0;
  color: var(--text-dim);
  font-size: 12.5px;
  text-align: center;
}

.result-list {
  display: flex;
  flex-direction: column;
  gap: 9px;
  list-style: none;
}

.result-list li {
  padding: 11px 12px;
  border: 1px solid var(--border);
  border-radius: 10px;
  background: var(--panel-2);
}

.result-list li.ok {
  border-color: rgba(74, 222, 128, 0.32);
}

.result-list li.fail {
  border-color: rgba(248, 113, 113, 0.32);
}

.result-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 10px;
}

.result-name {
  font-size: 13px;
  font-weight: 600;
}

.result-state {
  padding: 1px 8px;
  border-radius: 999px;
  font-size: 11px;
}

.result-list li.ok .result-state {
  color: #86efac;
  background: rgba(74, 222, 128, 0.14);
}

.result-list li.fail .result-state {
  color: #fca5a5;
  background: rgba(248, 113, 113, 0.14);
}

.result-body {
  margin-top: 7px;
  color: var(--text-dim);
  font-size: 12px;
  line-height: 1.5;
}

.result-error {
  margin-top: 7px;
  color: #fca5a5;
  font-size: 12px;
  line-height: 1.5;
  word-break: break-word;
}

@media (max-width: 1000px) {
  .widgets-layout {
    grid-template-columns: 1fr;
  }
}

@media (max-width: 640px) {
  .panel-card {
    padding: 14px;
  }

  .field-actions .btn,
  .save-btn {
    width: 100%;
  }
}
</style>
