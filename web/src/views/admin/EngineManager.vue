<template>
  <div>
    <div class="page-head">
      <div>
        <h2 class="panel-title">搜索引擎</h2>
        <p class="panel-subtitle">首页搜索框使用的引擎，地址中用 <code>{query}</code> 表示关键词占位符</p>
      </div>
      <button class="btn" @click="openEdit(null)">＋ 添加引擎</button>
    </div>

    <div class="panel-card">
      <div class="table-wrap">
        <table class="table">
          <thead>
            <tr>
              <th>名称</th>
              <th>搜索地址</th>
              <th style="width: 92px">启用</th>
              <th style="width: 140px">操作</th>
            </tr>
          </thead>
          <tbody>
            <tr v-for="engine in engines" :key="engine.id">
              <td class="name-cell">{{ engine.name }}</td>
              <td class="url-cell"><code>{{ engine.url }}</code></td>
              <td>
                <label class="switch" :title="engine.enabled === 1 ? '点击停用' : '点击启用'">
                  <input type="checkbox" :checked="engine.enabled === 1" @change="toggle(engine)" />
                  <span class="slider"></span>
                </label>
              </td>
              <td>
                <div class="actions">
                  <button class="btn ghost small" @click="openEdit(engine)">编辑</button>
                  <button class="btn danger small" @click="remove(engine)">删除</button>
                </div>
              </td>
            </tr>
            <tr v-if="!engines.length">
              <td colspan="4" class="empty-cell">暂无搜索引擎，添加后首页会显示搜索框。</td>
            </tr>
          </tbody>
        </table>
      </div>

      <div class="examples">
        <span>常用示例：</span>
        <button
          v-for="example in examples"
          :key="example.name"
          type="button"
          @click="useExample(example)"
        >
          {{ example.name }}
        </button>
      </div>
    </div>

    <div v-if="editing" class="modal-mask" @click.self="editing = false">
      <div class="modal">
        <h3>{{ form.id ? '编辑搜索引擎' : '添加搜索引擎' }}</h3>
        <div class="field">
          <label>名称</label>
          <input v-model.trim="form.name" class="input" type="text" maxlength="20" placeholder="如：必应" />
        </div>
        <div class="field">
          <label>搜索地址</label>
          <input
            v-model.trim="form.url"
            class="input"
            type="text"
            placeholder="https://www.bing.com/search?q={query}"
          />
          <p class="field-hint">必须包含 <code>{query}</code>，搜索时会被替换成 URL 编码后的关键词。</p>
        </div>
        <div class="modal-footer">
          <button class="btn ghost" @click="editing = false">取消</button>
          <button class="btn" :disabled="saving" @click="save">{{ saving ? '保存中…' : '保存' }}</button>
        </div>
      </div>
    </div>
  </div>
</template>

<script setup>
import { ref, inject, onMounted } from 'vue';
import { api } from '../../api.js';

const toast = inject('toast');
const engines = ref([]);
const editing = ref(false);
const saving = ref(false);
const form = ref({ id: 0, name: '', url: '' });

const examples = [
  { name: '必应', url: 'https://www.bing.com/search?q={query}' },
  { name: '百度', url: 'https://www.baidu.com/s?wd={query}' },
  { name: 'Google', url: 'https://www.google.com/search?q={query}' },
  { name: 'DuckDuckGo', url: 'https://duckduckgo.com/?q={query}' }
];

async function load() {
  try {
    engines.value = await api.engines();
  } catch (err) {
    toast(err.message, 'error');
  }
}

function openEdit(engine) {
  form.value = engine
    ? { id: engine.id, name: engine.name, url: engine.url }
    : { id: 0, name: '', url: 'https://www.bing.com/search?q={query}' };
  editing.value = true;
}

function useExample(example) {
  form.value = { id: 0, name: example.name, url: example.url };
  editing.value = true;
}

async function save() {
  if (!form.value.name || !form.value.url) {
    toast('请填写名称和地址', 'error');
    return;
  }
  if (!form.value.url.includes('{query}')) {
    toast('地址必须包含 {query} 占位符', 'error');
    return;
  }
  saving.value = true;
  try {
    if (form.value.id) await api.updateEngine(form.value.id, form.value);
    else await api.createEngine(form.value);
    toast('搜索引擎已保存');
    editing.value = false;
    await load();
  } catch (err) {
    toast(err.message, 'error');
  } finally {
    saving.value = false;
  }
}

async function toggle(engine) {
  try {
    await api.updateEngine(engine.id, { enabled: engine.enabled !== 1 });
    await load();
  } catch (err) {
    toast(err.message, 'error');
    await load();
  }
}

async function remove(engine) {
  if (!confirm(`确定删除搜索引擎「${engine.name}」吗？`)) return;
  try {
    await api.deleteEngine(engine.id);
    toast('搜索引擎已删除');
    await load();
  } catch (err) {
    toast(err.message, 'error');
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

.panel-subtitle code,
.field-hint code {
  padding: 1px 5px;
  border-radius: 4px;
  color: #bae6fd;
  background: rgba(56, 189, 248, 0.1);
  font-size: 11.5px;
}

.panel-card {
  padding: 20px;
  border: 1px solid var(--border);
  border-radius: var(--radius);
  background: var(--panel);
}

.table-wrap {
  overflow-x: auto;
}

.name-cell {
  font-weight: 550;
}

.url-cell {
  max-width: 480px;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.url-cell code {
  color: var(--text-dim);
  font-family: 'Cascadia Code', Consolas, monospace;
  font-size: 11.5px;
}

.empty-cell {
  padding: 40px 0 !important;
  color: var(--text-dim);
  text-align: center !important;
}

.examples {
  display: flex;
  align-items: center;
  gap: 6px;
  flex-wrap: wrap;
  margin-top: 16px;
  padding-top: 14px;
  border-top: 1px solid var(--border);
  color: var(--text-dim);
  font-size: 11.5px;
}

.examples button {
  padding: 3px 9px;
  border: 1px solid var(--border);
  border-radius: 6px;
  color: var(--text-dim);
  background: transparent;
  font-family: inherit;
  font-size: 11.5px;
  cursor: pointer;
}

.examples button:hover {
  border-color: rgba(var(--primary-rgb), 0.4);
  color: var(--primary);
}

.field-hint {
  margin-top: 6px;
  color: #61728c;
  font-size: 11px;
}

/* 开关 */
.switch {
  position: relative;
  display: inline-block;
  width: 40px;
  height: 22px;
}

.switch input {
  width: 0;
  height: 0;
  opacity: 0;
}

.slider {
  position: absolute;
  inset: 0;
  border: 1px solid var(--border);
  border-radius: 999px;
  background: var(--panel-2);
  cursor: pointer;
  transition: 0.2s;
}

.slider::before {
  content: '';
  position: absolute;
  top: 3px;
  left: 3px;
  width: 16px;
  height: 16px;
  border-radius: 50%;
  background: var(--text-dim);
  transition: 0.2s;
}

.switch input:checked + .slider {
  border-color: var(--primary);
  background: rgba(56, 189, 248, 0.22);
}

.switch input:checked + .slider::before {
  background: var(--primary);
  transform: translateX(18px);
}

@media (max-width: 640px) {
  .page-head {
    flex-direction: column;
  }

  .panel-card {
    padding: 14px;
  }
}
</style>
