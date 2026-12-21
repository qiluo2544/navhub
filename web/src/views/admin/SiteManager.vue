<template>
  <div>
    <div class="page-head">
      <div>
        <h2 class="panel-title">网站管理</h2>
        <p class="panel-subtitle">共 {{ sites.length }} 个站点，拖动左侧手柄排序（同一分类内），支持图标上传与快捷添加</p>
      </div>
      <div class="head-actions">
        <button class="btn ghost" @click="discoveryOpen = true">服务发现</button>
        <label class="btn ghost upload-btn">
          {{ importing ? '导入中…' : '导入 Edge 收藏夹' }}
          <input type="file" accept=".html,.htm,text/html" hidden :disabled="importing" @change="importBookmarks" />
        </label>
        <button class="btn" @click="openEdit(null)">＋ 添加网站</button>
      </div>
    </div>

    <div class="panel-card">
      <div class="panel-header">
        <div class="filters">
          <select v-model.number="filterCat" class="select filter-select">
            <option :value="0">全部分类</option>
            <option v-for="cat in categories" :key="cat.id" :value="cat.id">{{ cat.name }}</option>
          </select>
          <input v-model="keyword" class="input search-input" type="search" placeholder="搜索网站名称…" />
        </div>
        <span class="result-count">{{ filteredSites.length }} 个结果</span>
      </div>

      <div class="table-wrap">
        <table class="table site-table">
          <thead>
            <tr>
              <th style="width: 60px">排序</th>
              <th style="width: 54px">图标</th>
              <th>名称</th>
              <th>地址</th>
              <th style="width: 110px">分类</th>
              <th>描述</th>
              <th style="width: 138px">操作</th>
            </tr>
          </thead>
          <tbody @pointerdown="onPointerDown">
            <tr
              v-for="site in filteredSites"
              :key="site.id"
              :data-sort-key="String(site.id)"
              :class="{
                'drag-source': draggingKey === String(site.id),
                'drop-before': dropKey === String(site.id) && dropPos === 'before',
                'drop-after': dropKey === String(site.id) && dropPos === 'after'
              }"
            >
              <td>
                <button
                  class="drag-handle"
                  type="button"
                  data-drag-handle
                  title="拖动调整顺序（同一分类内）"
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
              <td>
                <span class="mini-icon" :style="tintStyle(site.name)">
                  <span>{{ initialOf(site.name) }}</span>
                  <img
                    v-if="site.icon && !brokenIcons[site.id]"
                    :src="site.icon"
                    alt=""
                    loading="lazy"
                    referrerpolicy="no-referrer"
                    @error="brokenIcons[site.id] = true"
                  />
                </span>
              </td>
              <td class="name-cell">{{ site.name }}</td>
              <td class="url-cell">
                <a v-if="site.url_https" :href="site.url_https" target="_blank" rel="noopener noreferrer">
                  {{ site.url_https }}
                </a>
                <a v-if="site.url_http" :href="site.url_http" target="_blank" rel="noopener noreferrer">
                  {{ site.url_http }}
                </a>
              </td>
              <td><span class="cat-badge">{{ site.category_name || '-' }}</span></td>
              <td class="desc-cell">{{ site.description || '-' }}</td>
              <td>
                <div class="actions">
                  <button class="btn ghost small" @click="openEdit(site)">编辑</button>
                  <button class="btn danger small" @click="remove(site)">删除</button>
                </div>
              </td>
            </tr>
            <tr v-if="!filteredSites.length">
              <td colspan="7" class="empty-cell">
                {{ sites.length ? '没有匹配的网站。' : '暂无网站，点击右上角「添加网站」开始。' }}
              </td>
            </tr>
          </tbody>
        </table>
      </div>
    </div>

    <!-- 编辑弹窗 -->
    <SiteFormModal
      v-if="modalOpen"
      :categories="categories"
      :site="editingSite"
      :default-category-id="defaultCategoryId"
      @close="closeModal"
      @saved="onSaved"
    />

    <DiscoveryModal
      v-if="discoveryOpen"
      :categories="categories"
      @close="discoveryOpen = false"
      @done="onDiscovered"
    />
  </div>
</template>

<script setup>
import { ref, computed, inject, onMounted } from 'vue';
import { api } from '../../api.js';
import SiteFormModal from '../../components/SiteFormModal.vue';
import DiscoveryModal from './DiscoveryModal.vue';
import { parseBookmarksHtml } from '../../utils/bookmarks.js';
import { useDragSort } from '../../composables/useDragSort.js';

const toast = inject('toast');
const sites = ref([]);
const categories = ref([]);
const filterCat = ref(0);
const keyword = ref('');
const brokenIcons = ref({});
const modalOpen = ref(false);
const editingSite = ref(null);
const defaultCategoryId = ref(0);
const importing = ref(false);
const discoveryOpen = ref(false);

// 列表按「分类顺序 → 分类内 sort → id」展示：同一分类的行挨在一起，拖动排序才直观
const filteredSites = computed(() => {
  const order = new Map();
  categories.value.forEach((cat, i) => order.set(cat.id, i));
  const catIndex = (id) => (order.has(id) ? order.get(id) : 9999);
  return sites.value
    .filter((site) => {
      if (filterCat.value && site.category_id !== filterCat.value) return false;
      if (keyword.value && !site.name.toLowerCase().includes(keyword.value.toLowerCase())) return false;
      return true;
    })
    .slice()
    .sort((a, b) => {
      const diff = catIndex(a.category_id) - catIndex(b.category_id);
      if (diff !== 0) return diff;
      if (a.sort !== b.sort) return a.sort - b.sort;
      return a.id - b.id;
    });
});

function initialOf(name) {
  return String(name || '?').trim().slice(0, 1).toUpperCase();
}

function hashName(name) {
  let hash = 0;
  const value = String(name || '');
  for (let i = 0; i < value.length; i += 1) hash = (hash * 31 + value.charCodeAt(i)) >>> 0;
  return hash;
}

function tintStyle(name) {
  const hue = hashName(name) % 360;
  return {
    background: `linear-gradient(135deg, hsl(${hue} 68% 42%), hsl(${(hue + 45) % 360} 65% 30%))`
  };
}

function categorySites(categoryId) {
  return sites.value.filter((site) => site.category_id === categoryId);
}

function siteByKey(key) {
  return sites.value.find((site) => String(site.id) === String(key));
}

// 排序只在同一分类内有意义（接口也是按分类写入 sort），跨分类的行不接受落位
const { draggingKey, dropKey, dropPos, onPointerDown } = useDragSort({
  canDrop: (fromKey, toKey) => {
    const from = siteByKey(fromKey);
    const over = siteByKey(toKey);
    return !!from && !!over && from.category_id === over.category_id;
  },
  onReorder: async (fromKey, toKey, pos) => {
    const from = siteByKey(fromKey);
    const over = siteByKey(toKey);
    if (!from || !over || from.category_id !== over.category_id) return;

    const list = categorySites(from.category_id).slice();
    const index = list.findIndex((site) => site.id === from.id);
    if (index < 0) return;
    list.splice(index, 1);
    const target = list.findIndex((site) => site.id === over.id);
    if (target < 0) return;
    list.splice(target + (pos === 'after' ? 1 : 0), 0, from);

    try {
      await api.reorderSites(from.category_id, list.map((site) => site.id));
      await load();
    } catch (err) {
      toast(err.message, 'error');
    }
  }
});

function openEdit(site) {
  editingSite.value = site || null;
  defaultCategoryId.value = filterCat.value || (categories.value[0] && categories.value[0].id) || 0;
  modalOpen.value = true;
}

function closeModal() {
  modalOpen.value = false;
  editingSite.value = null;
}

async function onSaved(message) {
  closeModal();
  toast(message || '网站已保存');
  await load();
}

async function onDiscovered(message) {
  discoveryOpen.value = false;
  toast(message || '服务发现完成');
  await load();
}

async function remove(site) {
  if (!confirm(`确定删除网站「${site.name}」吗？`)) return;
  try {
    await api.deleteSite(site.id);
    toast('网站已删除');
    await load();
  } catch (err) {
    toast(err.message, 'error');
  }
}

async function importBookmarks(event) {
  const file = event.target.files && event.target.files[0];
  if (!file) return;
  if (file.size > 20 * 1024 * 1024) {
    toast('收藏夹文件不能超过 20MB', 'error');
    event.target.value = '';
    return;
  }
  importing.value = true;
  try {
    const html = await file.text();
    const parsed = parseBookmarksHtml(html);
    if (!parsed.categories.length) throw new Error('没有在文件里找到可导入的书签');
    const ok = confirm(
      `解析到 ${parsed.categories.length} 个文件夹、${parsed.total} 个书签。\n` +
        '导入采用合并方式：同名分类会合并，重复地址会跳过，不会覆盖现有网站。是否继续？'
    );
    if (!ok) return;
    const res = await api.importBookmarks(parsed.categories);
    toast(`导入完成：新增 ${res.sites} 个网站、${res.categories} 个分类，跳过 ${res.skipped} 个重复项`);
    await load();
  } catch (err) {
    toast(err.message || '导入失败', 'error');
  } finally {
    importing.value = false;
    event.target.value = '';
  }
}

async function load() {
  try {
    [sites.value, categories.value] = await Promise.all([api.sites(), api.categories()]);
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

.panel-card {
  padding: 20px;
  border: 1px solid var(--border);
  border-radius: var(--radius);
  background: var(--panel);
}

.panel-header {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  margin-bottom: 14px;
  flex-wrap: wrap;
}

.filters {
  display: flex;
  gap: 9px;
  flex-wrap: wrap;
}

.filter-select {
  width: 150px;
}

.search-input {
  width: 210px;
}

.result-count {
  color: var(--text-dim);
  font-size: 11.5px;
}

.table-wrap {
  overflow-x: auto;
}

.site-table {
  min-width: 850px;
}

.mini-icon {
  position: relative;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 32px;
  height: 32px;
  overflow: hidden;
  border-radius: 8px;
  color: #fff;
  background: var(--panel-2);
  font-size: 13px;
  font-weight: 700;
}

.mini-icon img {
  position: absolute;
  inset: 0;
  width: 100%;
  height: 100%;
  object-fit: cover;
  background: #fff;
}

.name-cell {
  font-weight: 550;
}

.url-cell,
.desc-cell {
  max-width: 250px;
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

.cat-badge {
  display: inline-block;
  padding: 2px 8px;
  border-radius: 6px;
  color: var(--text-dim);
  background: rgba(255, 255, 255, 0.055);
  font-size: 11.5px;
  white-space: nowrap;
}

.empty-cell {
  padding: 40px 0 !important;
  color: var(--text-dim);
  text-align: center !important;
}

.head-actions {
  display: flex;
  align-items: center;
  gap: 8px;
  flex-wrap: wrap;
}

.upload-btn {
  align-self: flex-start;
}

@media (max-width: 640px) {
  .page-head {
    flex-direction: column;
  }

  .panel-card {
    padding: 14px;
  }

  .filter-select,
  .search-input {
    width: 100%;
  }

  .filters {
    width: 100%;
  }
}
</style>
