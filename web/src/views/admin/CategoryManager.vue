<template>
  <div>
    <div class="page-head">
      <div>
        <h2 class="panel-title">分类管理</h2>
        <p class="panel-subtitle">拖动左侧手柄调整显示顺序，首页会按此顺序分组展示</p>
      </div>
    </div>

    <div class="panel-card">
      <div class="add-row">
        <input
          v-model.trim="newName"
          class="input add-input"
          type="text"
          maxlength="20"
          placeholder="新分类名称，例如：影音娱乐"
          @keyup.enter="add"
        />
        <button class="btn" :disabled="adding || !newName" @click="add">
          {{ adding ? '添加中…' : '＋ 添加分类' }}
        </button>
      </div>

      <div class="table-wrap">
        <table class="table">
          <thead>
            <tr>
              <th style="width: 60px">排序</th>
              <th>分类名称</th>
              <th style="width: 96px">网站数</th>
              <th style="width: 170px">操作</th>
            </tr>
          </thead>
          <tbody @pointerdown="onPointerDown">
            <tr
              v-for="cat in categories"
              :key="cat.id"
              :data-sort-key="String(cat.id)"
              :class="{
                'drag-source': draggingKey === String(cat.id),
                'drop-before': dropKey === String(cat.id) && dropPos === 'before',
                'drop-after': dropKey === String(cat.id) && dropPos === 'after'
              }"
            >
              <td>
                <button
                  class="drag-handle"
                  type="button"
                  data-drag-handle
                  title="拖动调整顺序"
                  aria-label="拖动调整顺序"
                >
                  <svg viewBox="0 0 16 16" fill="currentColor" aria-hidden="true">
                    <circle cx="5.5" cy="4" r="1.3" />
                    <circle cx="10.5" cy="4" r="1.3" />
                    <circle cx="5.5" cy="8" r="1.3" />
                    <circle cx="10.5" cy="8" r="1.3" />
                    <circle cx="5.5" cy="12" r="1.3" />
                    <circle cx="10.5" cy="12" r="1.3" />
                  </svg>
                </button>
              </td>
              <td class="name-cell">{{ cat.name }}</td>
              <td><span class="count-badge">{{ cat.site_count }}</span></td>
              <td>
                <div class="actions">
                  <button class="btn ghost small" @click="openEdit(cat)">重命名</button>
                  <button class="btn danger small" @click="remove(cat)">删除</button>
                </div>
              </td>
            </tr>
            <tr v-if="!categories.length">
              <td colspan="4" class="empty-cell">暂无分类，请先添加一个分类。</td>
            </tr>
          </tbody>
        </table>
      </div>

      <p class="tip">提示：删除分类会同时删除该分类下的所有网站，操作不可恢复。</p>
    </div>

    <div v-if="editing" class="modal-mask" @click.self="editing = false">
      <div class="modal">
        <h3>重命名分类</h3>
        <div class="field">
          <label>分类名称</label>
          <input v-model.trim="editName" class="input" type="text" maxlength="20" @keyup.enter="save" />
        </div>
        <div class="modal-footer">
          <button class="btn ghost" @click="editing = false">取消</button>
          <button class="btn" :disabled="saving || !editName" @click="save">
            {{ saving ? '保存中…' : '保存' }}
          </button>
        </div>
      </div>
    </div>
  </div>
</template>

<script setup>
import { ref, inject, onMounted } from 'vue';
import { api } from '../../api.js';
import { useDragSort } from '../../composables/useDragSort.js';

const toast = inject('toast');
const categories = ref([]);
const newName = ref('');
const adding = ref(false);
const editing = ref(false);
const saving = ref(false);
const editId = ref(0);
const editName = ref('');

const { draggingKey, dropKey, dropPos, onPointerDown } = useDragSort({
  onReorder: async (fromKey, toKey, pos) => {
    const list = categories.value.slice();
    const index = list.findIndex((cat) => String(cat.id) === String(fromKey));
    if (index < 0) return;
    const [moved] = list.splice(index, 1);
    const target = list.findIndex((cat) => String(cat.id) === String(toKey));
    if (target < 0) return;
    list.splice(target + (pos === 'after' ? 1 : 0), 0, moved);

    // 先本地重排，界面立即跟手；写入失败再回滚
    categories.value = list;
    try {
      await api.reorderCategories(list.map((cat) => cat.id));
    } catch (err) {
      toast(err.message, 'error');
      await load();
    }
  }
});

async function load() {
  try {
    categories.value = await api.categories();
  } catch (err) {
    toast(err.message, 'error');
  }
}

async function add() {
  if (!newName.value) return;
  adding.value = true;
  try {
    await api.createCategory(newName.value);
    newName.value = '';
    toast('分类已添加');
    await load();
  } catch (err) {
    toast(err.message, 'error');
  } finally {
    adding.value = false;
  }
}

function openEdit(cat) {
  editId.value = cat.id;
  editName.value = cat.name;
  editing.value = true;
}

async function save() {
  if (!editName.value) return;
  saving.value = true;
  try {
    await api.updateCategory(editId.value, { name: editName.value });
    toast('分类已更新');
    editing.value = false;
    await load();
  } catch (err) {
    toast(err.message, 'error');
  } finally {
    saving.value = false;
  }
}

async function remove(cat) {
  if (!confirm(`确定删除分类「${cat.name}」及其下 ${cat.site_count} 个网站吗？`)) return;
  try {
    await api.deleteCategory(cat.id);
    toast('分类已删除');
    await load();
  } catch (err) {
    toast(err.message, 'error');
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

.panel-card {
  padding: 20px;
  border: 1px solid var(--border);
  border-radius: var(--radius);
  background: var(--panel);
}

.add-row {
  display: flex;
  gap: 10px;
  margin-bottom: 18px;
}

.add-input {
  max-width: 340px;
}

.table-wrap {
  overflow-x: auto;
}

.name-cell {
  font-weight: 550;
}

.count-badge {
  display: inline-block;
  min-width: 24px;
  padding: 1px 7px;
  border-radius: 999px;
  color: var(--text-dim);
  background: rgba(255, 255, 255, 0.06);
  font-size: 11.5px;
  text-align: center;
  font-variant-numeric: tabular-nums;
}

.empty-cell {
  padding: 36px 0 !important;
  color: var(--text-dim);
  text-align: center !important;
}

.tip {
  margin-top: 14px;
  color: var(--text-dim);
  font-size: 11.5px;
}

@media (max-width: 640px) {
  .panel-card {
    padding: 14px;
  }

  .add-row {
    flex-wrap: wrap;
  }

  .add-input {
    max-width: none;
    flex: 1;
    min-width: 180px;
  }
}
</style>
