<template>
  <div class="modal-mask" @click.self="emit('close')">
    <div class="modal discovery-modal">
      <h3>服务发现</h3>

      <div class="scan-state">
        <span class="state-pill" :class="scan.docker.available ? 'ok' : 'off'">
          Docker：{{ scan.docker.available ? `可用（${scan.docker.count} 个运行中容器）` : '不可用' }}
        </span>
        <span class="state-pill" :class="scan.ports.available ? 'ok' : 'off'">
          本机端口：{{ scan.ports.available ? `发现 ${scan.ports.count} 个监听端口` : '不可用' }}
        </span>
        <span v-if="scan.lanIp" class="state-pill">内网地址：{{ scan.lanIp }}</span>
      </div>
      <p v-if="!scan.docker.available && scan.docker.reason" class="hint-line">{{ scan.docker.reason }}</p>
      <p v-if="!scan.ports.available && scan.ports.reason" class="hint-line">{{ scan.ports.reason }}</p>

      <div v-if="loading" class="scan-body">
        <span class="loader"></span>
        <p>正在扫描容器与端口…</p>
      </div>

      <div v-else-if="error" class="scan-body">
        <p class="error-line">{{ error }}</p>
      </div>

      <template v-else>
        <div v-if="candidates.length" class="cand-toolbar">
          <button class="btn ghost small" type="button" @click="selectSuggested">勾选推荐项</button>
          <button class="btn ghost small" type="button" @click="selected = []">清空</button>
          <span class="cand-count">已选 {{ selected.length }} / {{ candidates.length }}</span>
        </div>

        <ul v-if="candidates.length" class="cand-list">
          <li v-for="item in candidates" :key="item.key">
            <label class="cand" :class="{ selected: isSelected(item.key), muted: item.exists }">
              <input
                type="checkbox"
                :checked="isSelected(item.key)"
                :disabled="item.exists"
                @change="toggle(item.key)"
              />
              <span class="cand-main">
                <span class="cand-name">
                  {{ item.name }}
                  <em v-if="item.source === 'docker'" class="tag docker">Docker</em>
                  <em v-else class="tag">端口</em>
                  <em v-if="item.dependency" class="tag warn">依赖组件</em>
                  <em v-if="item.exists" class="tag">已存在</em>
                </span>
                <span class="cand-url">{{ item.url }}</span>
              </span>
            </label>
          </li>
        </ul>

        <p v-else class="scan-empty">没有发现可生成的卡片。挂载 /var/run/docker.sock 或确认本机有服务在监听。</p>

        <div v-if="candidates.length" class="target-row">
          <label class="target-label">生成到</label>
          <select v-model="targetCategory" class="select target-select">
            <option value="__new__">新建分类</option>
            <option v-for="cat in categories" :key="cat.id" :value="String(cat.id)">{{ cat.name }}</option>
          </select>
          <input
            v-if="targetCategory === '__new__'"
            v-model.trim="newCategoryName"
            class="input target-input"
            type="text"
            maxlength="20"
            placeholder="分类名称"
          />
        </div>
      </template>

      <p v-if="applyError" class="error-line">{{ applyError }}</p>

      <div class="modal-footer">
        <button class="btn ghost" type="button" @click="emit('close')">取消</button>
        <button class="btn" type="button" :disabled="applying || !selected.length" @click="apply">
          {{ applying ? '生成中…' : `生成 ${selected.length} 张卡片` }}
        </button>
      </div>
    </div>
  </div>
</template>

<script setup>
import { ref, computed, onMounted } from 'vue';
import { api } from '../../api.js';

const props = defineProps({
  categories: { type: Array, default: () => [] }
});

const emit = defineEmits(['close', 'done']);

const loading = ref(true);
const error = ref('');
const applyError = ref('');
const applying = ref(false);
const scan = ref({ docker: { available: false, reason: '', count: 0 }, ports: { available: false, reason: '', count: 0 }, lanIp: '', candidates: [] });
const selected = ref([]);
const targetCategory = ref('__new__');
const newCategoryName = ref('服务发现');

const candidates = computed(() => scan.value.candidates || []);

function isSelected(key) {
  return selected.value.includes(key);
}

function toggle(key) {
  selected.value = isSelected(key) ? selected.value.filter((item) => item !== key) : [...selected.value, key];
}

// 推荐项：高置信度、不是依赖组件、且系统里还不存在
function selectSuggested() {
  selected.value = candidates.value
    .filter((item) => !item.exists && !item.dependency && item.confidence === 'high')
    .map((item) => item.key);
}

async function load() {
  loading.value = true;
  error.value = '';
  try {
    const data = await api.discovery();
    scan.value = data;
    const existing = (props.categories || []).find((cat) => cat.name === '服务发现');
    targetCategory.value = existing ? String(existing.id) : '__new__';
    selectSuggested();
  } catch (err) {
    error.value = err.message || '扫描失败';
  } finally {
    loading.value = false;
  }
}

async function apply() {
  const picked = candidates.value.filter((item) => isSelected(item.key));
  if (!picked.length) return;
  if (targetCategory.value === '__new__' && !newCategoryName.value) {
    applyError.value = '请填写新分类名称';
    return;
  }
  applying.value = true;
  applyError.value = '';
  try {
    const isNew = targetCategory.value === '__new__';
    const res = await api.applyDiscovery({
      category_id: isNew ? 0 : Number(targetCategory.value),
      category_name: isNew ? newCategoryName.value : '',
      items: picked.map((item) => ({
        name: item.name,
        url: item.url,
        icon: item.icon,
        description: item.description
      }))
    });
    const extra = res.skipped ? `，跳过 ${res.skipped} 个重复项` : '';
    emit('done', `已生成 ${res.created} 张卡片${extra}`);
  } catch (err) {
    applyError.value = err.message || '生成失败';
  } finally {
    applying.value = false;
  }
}

onMounted(load);
</script>

<style scoped>
.discovery-modal {
  max-width: 640px;
}

.scan-state {
  display: flex;
  flex-wrap: wrap;
  gap: 6px;
  margin-bottom: 10px;
}

.state-pill {
  padding: 3px 9px;
  border: 1px solid var(--border);
  border-radius: 999px;
  color: var(--text-dim);
  font-size: 11.5px;
}

.state-pill.ok {
  border-color: rgba(74, 222, 128, 0.35);
  color: #86efac;
}

.state-pill.off {
  border-color: rgba(248, 113, 113, 0.3);
  color: #fca5a5;
}

.hint-line {
  margin-bottom: 6px;
  color: var(--text-dim);
  font-size: 11.5px;
  line-height: 1.5;
}

.scan-body {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 10px;
  padding: 26px 0;
  color: var(--text-dim);
  font-size: 13px;
}

.scan-body .loader {
  width: 22px;
  height: 22px;
  border: 2px solid var(--border);
  border-top-color: var(--primary);
  border-radius: 50%;
  animation: spin 0.8s linear infinite;
}

@keyframes spin {
  to {
    transform: rotate(360deg);
  }
}

.cand-toolbar {
  display: flex;
  align-items: center;
  gap: 8px;
  margin: 6px 0 8px;
}

.cand-count {
  margin-left: auto;
  color: var(--text-dim);
  font-size: 11.5px;
}

.cand-list {
  max-height: 42vh;
  overflow-y: auto;
  margin: 0;
  padding: 0;
  border: 1px solid var(--border);
  border-radius: 10px;
  list-style: none;
}

.cand-list li + li {
  border-top: 1px solid var(--border);
}

.cand {
  display: flex;
  align-items: flex-start;
  gap: 10px;
  padding: 9px 12px;
  cursor: pointer;
  transition: background 0.15s ease;
}

.cand:hover {
  background: rgba(var(--primary-rgb), 0.05);
}

.cand.selected {
  background: rgba(var(--primary-rgb), 0.08);
}

.cand.muted {
  opacity: 0.55;
  cursor: default;
}

.cand input {
  margin-top: 3px;
  accent-color: var(--primary);
}

.cand-main {
  display: flex;
  flex-direction: column;
  gap: 2px;
  min-width: 0;
}

.cand-name {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 6px;
  font-size: 13px;
  font-weight: 600;
}

.tag {
  padding: 0 6px;
  border-radius: 999px;
  color: var(--text-dim);
  background: rgba(255, 255, 255, 0.07);
  font-size: 10px;
  font-style: normal;
  font-weight: 500;
}

.tag.docker {
  color: #7dd3fc;
  background: rgba(56, 189, 248, 0.14);
}

.tag.warn {
  color: #fcd34d;
  background: rgba(250, 204, 21, 0.14);
}

.cand-url {
  overflow: hidden;
  color: var(--text-dim);
  font-size: 11.5px;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.scan-empty {
  padding: 22px 0;
  color: var(--text-dim);
  font-size: 12.5px;
  text-align: center;
}

.target-row {
  display: flex;
  align-items: center;
  gap: 8px;
  margin-top: 12px;
}

.target-label {
  flex-shrink: 0;
  color: var(--text-dim);
  font-size: 12.5px;
}

.target-select {
  width: 150px;
}

.target-input {
  flex: 1;
  min-width: 0;
}

.error-line {
  margin-top: 10px;
  color: var(--danger);
  font-size: 12.5px;
}
</style>
