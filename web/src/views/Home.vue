<template>
  <div
    class="home"
    :class="{
      'has-bg': !!bgImage,
      'bg-blur': settings.backgroundBlur,
      managing: manageMode,
      'bg-contain': bgMode === 'contain',
      'theme-light': theme === 'light',
      'link-dragging': linkDragging
    }"
    :style="accentVars"
    @dragover="onDragOver"
    @dragleave="onDragLeave"
    @drop="onDropLink"
  >
    <div class="bg-image" :style="bgStyle"></div>
    <div class="bg-shade"></div>
    <div class="ambient ambient-a"></div>
    <div class="ambient ambient-b"></div>

    <!-- 访问密码门禁 -->
    <div v-if="accessRequired" class="gate">
      <form class="gate-card" @submit.prevent="submitAccess">
        <span class="gate-badge">
          <svg viewBox="0 0 24 24" aria-hidden="true">
            <rect x="5" y="10.5" width="14" height="10" rx="2.4" fill="none" stroke="currentColor" stroke-width="1.7" />
            <path
              d="M8.5 10.5V8a3.5 3.5 0 0 1 7 0v2.5"
              fill="none"
              stroke="currentColor"
              stroke-width="1.7"
              stroke-linecap="round"
            />
            <circle cx="12" cy="15.4" r="1.3" fill="currentColor" />
          </svg>
        </span>
        <h1>{{ settings.title || 'NavHub 导航' }}</h1>
        <p class="gate-desc">该导航页已开启访问密码保护，请输入访问密码后继续</p>
        <input
          v-model="accessPassword"
          class="gate-input"
          type="password"
          placeholder="访问密码"
          autocomplete="current-password"
        />
        <p v-if="accessError" class="gate-error">{{ accessError }}</p>
        <button class="gate-btn" type="submit" :disabled="accessLoading">
          {{ accessLoading ? '验证中…' : '进入导航' }}
        </button>
        <router-link to="/login" class="gate-link">管理员登录</router-link>
      </form>
    </div>

    <div v-else class="shell">
      <header class="topbar">
        <a class="brand" href="/" @click.prevent="scrollToTop" aria-label="NavHub 首页">
          <span class="brand-mark">
            <img src="/favicon.svg" alt="" aria-hidden="true" draggable="false" />
          </span>
          <span class="brand-name">NavHub</span>
        </a>

        <div class="topbar-right">
          <div v-if="isAdmin" class="user-box" :title="username || '管理员'">
            <span class="user-avatar" aria-hidden="true">{{ userInitial }}</span>
            <span class="user-name">{{ username || '管理员' }}</span>
          </div>
          <button
            class="icon-btn"
            :class="{ active: netMode !== 'auto' }"
            :title="netModeTitle"
            :aria-label="netModeTitle"
            @click="cycleNetMode"
          >
            <svg v-if="netMode === 'lan'" viewBox="0 0 24 24" aria-hidden="true">
              <path
                d="M4 11.2 12 4l8 7.2"
                fill="none"
                stroke="currentColor"
                stroke-width="1.7"
                stroke-linecap="round"
                stroke-linejoin="round"
              />
              <path
                d="M6.4 9.8V19h11.2V9.8"
                fill="none"
                stroke="currentColor"
                stroke-width="1.7"
                stroke-linecap="round"
                stroke-linejoin="round"
              />
              <path d="M10 19v-4.4h4V19" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linejoin="round" />
            </svg>
            <svg v-else-if="netMode === 'wan'" viewBox="0 0 24 24" aria-hidden="true">
              <path
                d="M7 18h10.2a3.8 3.8 0 0 0 .4-7.58A5.5 5.5 0 0 0 7.1 9.6 4.4 4.4 0 0 0 7 18Z"
                fill="none"
                stroke="currentColor"
                stroke-width="1.7"
                stroke-linejoin="round"
              />
            </svg>
            <svg v-else viewBox="0 0 24 24" aria-hidden="true">
              <circle cx="12" cy="12" r="8.2" fill="none" stroke="currentColor" stroke-width="1.7" />
              <path
                d="M3.8 12h16.4M12 3.8c2.4 2.4 3.6 5.2 3.6 8.2s-1.2 5.8-3.6 8.2c-2.4-2.4-3.6-5.2-3.6-8.2S9.6 6.2 12 3.8Z"
                fill="none"
                stroke="currentColor"
                stroke-width="1.5"
              />
            </svg>
          </button>
          <button
            class="icon-btn"
            :class="{ active: bgMode === 'overlay' }"
            :title="bgMode === 'overlay' ? '背景：自适应铺满（半透明），点击切换为完整显示整张图片' : '背景：完整显示整张图片（等比缩放铺满窗口），点击切换为半透明铺满'"
            :aria-label="bgMode === 'overlay' ? '切换为完整显示整张图片' : '切换为自适应铺满背景'"
            :aria-pressed="bgMode === 'overlay'"
            @click="toggleBgMode"
          >
            <svg viewBox="0 0 24 24" aria-hidden="true">
              <rect x="3" y="5" width="18" height="14" rx="2.4" fill="none" stroke="currentColor" stroke-width="1.7" />
              <circle cx="8.4" cy="9.6" r="1.4" fill="currentColor" />
              <path
                d="M4.2 17.2l4.6-4.2 3.3 3 2.6-2.4 5.1 4"
                fill="none"
                stroke="currentColor"
                stroke-width="1.6"
                stroke-linecap="round"
                stroke-linejoin="round"
              />
            </svg>
          </button>
          <button
            class="icon-btn"
            :title="theme === 'light' ? '浅色模式，点击切换为深色' : '深色模式，点击切换为浅色'"
            :aria-label="theme === 'light' ? '切换为深色模式' : '切换为浅色模式'"
            :aria-pressed="theme === 'light'"
            @click="toggleTheme"
          >
            <svg v-if="theme === 'light'" viewBox="0 0 24 24" aria-hidden="true">
              <path
                d="M20 14.2A8.2 8.2 0 0 1 9.8 4 8.4 8.4 0 1 0 20 14.2Z"
                fill="none"
                stroke="currentColor"
                stroke-width="1.7"
                stroke-linejoin="round"
              />
            </svg>
            <svg v-else viewBox="0 0 24 24" aria-hidden="true">
              <circle cx="12" cy="12" r="4.1" fill="none" stroke="currentColor" stroke-width="1.7" />
              <path
                d="M12 2.8v2.1M12 19.1v2.1M2.8 12h2.1M19.1 12h2.1M5.5 5.5 7 7M17 17l1.5 1.5M5.5 18.5 7 17M17 7l1.5-1.5"
                fill="none"
                stroke="currentColor"
                stroke-width="1.7"
                stroke-linecap="round"
              />
            </svg>
          </button>
          <button
            v-if="isAdmin"
            class="icon-btn"
            :class="{ active: manageMode }"
            :title="manageMode ? '退出管理' : '管理站点'"
            :aria-label="manageMode ? '退出管理' : '管理站点'"
            @click="manageMode = !manageMode"
          >
            <svg viewBox="0 0 24 24" aria-hidden="true">
              <path
                d="M4 20h4L18.5 9.5a2.1 2.1 0 0 0-3-3L5 17v3Z"
                fill="none"
                stroke="currentColor"
                stroke-width="1.7"
                stroke-linejoin="round"
              />
              <path d="M13.5 6.5l3 3" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" />
            </svg>
          </button>
          <router-link to="/login" class="icon-btn" title="管理后台" aria-label="管理后台">
            <svg viewBox="0 0 24 24" aria-hidden="true">
              <path
                d="M4 7h8M17 7h3M4 17h3M12 17h8"
                fill="none"
                stroke="currentColor"
                stroke-width="1.8"
                stroke-linecap="round"
              />
              <circle cx="14.5" cy="7" r="2.2" fill="none" stroke="currentColor" stroke-width="1.8" />
              <circle cx="9.5" cy="17" r="2.2" fill="none" stroke="currentColor" stroke-width="1.8" />
            </svg>
          </router-link>
        </div>
      </header>

      <section class="hero">
        <p class="greeting">
          <span class="greeting-dot"></span>
          {{ greeting }}
        </p>

        <h1 class="site-title" aria-label="当前时间">{{ heroTime }}</h1>

        <p class="site-subtitle">{{ heroDate }}</p>

        <form v-if="engines.length" class="search-box" role="search" @submit.prevent="doSearch">
            <div class="engine-picker">
              <select v-model.number="activeEngineId" aria-label="选择搜索引擎">
                <option v-for="engine in engines" :key="engine.id" :value="engine.id">
                  {{ engine.name }}
                </option>
              </select>
              <svg class="engine-chevron" viewBox="0 0 16 16" aria-hidden="true">
                <path
                  d="M4 6l4 4 4-4"
                  fill="none"
                  stroke="currentColor"
                  stroke-width="1.6"
                  stroke-linecap="round"
                  stroke-linejoin="round"
                />
              </svg>
            </div>
            <span class="search-divider"></span>
            <input
              ref="searchInput"
              v-model="keyword"
              class="search-input"
              type="search"
              :placeholder="searchPlaceholder"
              autocomplete="off"
              spellcheck="false"
              aria-label="搜索关键词"
            />
            <kbd class="key-hint">/</kbd>
            <button
              class="key-hint key-btn"
              type="button"
              title="打开命令面板（Ctrl / ⌘ + K）"
              aria-label="打开命令面板"
              @click="paletteOpen = true"
            >
              ⌘K
            </button>
            <button class="search-btn" type="submit" :title="`用 ${activeEngineName} 搜索`" aria-label="搜索">
              <svg viewBox="0 0 24 24" aria-hidden="true">
                <circle cx="10.8" cy="10.8" r="6.3" fill="none" stroke="currentColor" stroke-width="2" />
                <path d="M15.5 15.5L20 20" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" />
              </svg>
            </button>
          </form>

          <nav v-if="loaded && categoryPills.length" class="filters" aria-label="按分类筛选">
            <button
              class="filter-pill"
              :class="{ active: activeCategory === 0 }"
              :aria-pressed="activeCategory === 0"
              @click="activeCategory = 0"
            >
              全部
              <span class="pill-count">{{ sites.length }}</span>
            </button>
            <button
              v-for="cat in categoryPills"
              :key="cat.id"
              class="filter-pill"
              :class="{ active: activeCategory === cat.id }"
              :aria-pressed="activeCategory === cat.id"
              @click="activeCategory = cat.id"
            >
              {{ cat.name }}
              <span class="pill-count">{{ cat.count }}</span>
            </button>
          </nav>
        </section>

        <main class="main" @pointerdown="onMainPointerDown">
        <div v-if="manageMode" class="manage-bar">
          <button class="manage-btn primary" type="button" @click="openAdd(0)">＋ 添加网站</button>
          <label class="manage-btn upload-btn">
            {{ importing ? '导入中…' : '导入 Edge 收藏夹' }}
            <input type="file" accept=".html,.htm,text/html" hidden :disabled="importing" @change="importBookmarks" />
          </label>
          <button
            class="manage-btn"
            type="button"
            title="扫描 Docker 容器与本机端口，一键生成导航卡片"
            @click="discoveryOpen = true"
          >
            发现服务
          </button>
          <span class="manage-tip">
            {{
              linkDragging
                ? '松开鼠标即可用这个链接新建卡片'
                : '拖卡片 / 分类标题可排序；把链接拖到页面上可新建卡片'
            }}
          </span>
        </div>

        <div v-if="!loaded" class="loading-state" aria-live="polite">
          <span class="loader"></span>
          <p>正在加载导航…</p>
        </div>

        <div v-else-if="error" class="error-state" role="alert">
          <span class="state-icon">!</span>
          <p>加载失败：{{ error }}</p>
          <button class="retry-btn" @click="load">重新加载</button>
        </div>

        <template v-else>
          <section
            v-for="group in visibleGroups"
            :key="group.id"
            class="nav-group"
            :data-group-key="String(group.id)"
            :class="{
              'drag-source': groupDragKey === String(group.id),
              'drop-before': groupDropKey === String(group.id) && groupDropPos === 'before',
              'drop-after': groupDropKey === String(group.id) && groupDropPos === 'after'
            }"
          >
            <div class="group-head">
              <button
                v-if="manageMode"
                class="group-handle"
                type="button"
                data-group-handle
                title="拖动调整分类顺序"
                aria-label="拖动调整分类顺序"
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
              <h2>{{ group.name }}</h2>
              <span class="group-count">{{ group.sites.length }}</span>
              <button
                v-if="manageMode"
                class="group-add"
                type="button"
                :title="`在「${group.name}」里添加网站`"
                :aria-label="`在「${group.name}」里添加网站`"
                @click="openAdd(group.id)"
              >
                ＋
              </button>
              <span class="group-line"></span>
            </div>

            <div class="site-grid">
              <div
                v-for="(site, index) in group.sites"
                :key="site.id"
                class="site-item"
                :data-sort-key="String(site.id)"
                :class="{
                  'drag-source': cardDragKey === String(site.id),
                  'drop-before': cardDropKey === String(site.id) && cardDropPos === 'before',
                  'drop-after': cardDropKey === String(site.id) && cardDropPos === 'after'
                }"
                :style="{ '--i': Math.min(index, 12) }"
              >
                <a
                  class="site-card"
                  :href="effectiveUrl(site)"
                  target="_blank"
                  rel="noopener noreferrer"
                  :draggable="manageMode ? 'false' : null"
                  :data-drag-handle="manageMode ? '' : null"
                  :title="site.description ? `${site.name} · ${site.description}` : site.name"
                >
                  <span class="site-icon">
                    <span class="icon-fallback" :style="fallbackStyle(site.name)">
                      {{ initialOf(site.name) }}
                    </span>
                    <img
                      v-if="site.icon && !brokenIcons[site.id]"
                      :src="site.icon"
                      :alt="site.name"
                      loading="lazy"
                      decoding="async"
                      referrerpolicy="no-referrer"
                      @error="brokenIcons[site.id] = true"
                    />
                  </span>

                  <span class="site-body">
                    <span class="site-name">
                      {{ site.name }}
                      <em v-if="isUsingLan(site)" class="lan-tag" title="当前使用内网地址">内网</em>
                    </span>
                    <span class="site-desc">{{ site.description || hostOf(effectiveUrl(site)) }}</span>
                  </span>

                  <span class="site-arrow" aria-hidden="true">
                    <svg viewBox="0 0 20 20">
                      <path
                        d="M7 13L13 7M8 7h5v5"
                        fill="none"
                        stroke="currentColor"
                        stroke-width="1.7"
                        stroke-linecap="round"
                        stroke-linejoin="round"
                      />
                    </svg>
                  </span>
                </a>

                <div class="card-tools">
                  <template v-if="manageMode">
                    <button
                      class="tool-btn drag"
                      type="button"
                      data-drag-handle
                      title="拖动卡片排序（同一分类内）"
                      aria-label="拖动卡片排序"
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
                  </template>
                  <span v-if="site.url_http && site.url_https" class="proto-switch">
                    <a
                      class="proto-btn"
                      :href="site.url_http"
                      target="_blank"
                      rel="noopener noreferrer"
                      title="打开 http 地址"
                      @click.stop
                    >
                      http
                    </a>
                    <a
                      class="proto-btn"
                      :href="site.url_https"
                      target="_blank"
                      rel="noopener noreferrer"
                      title="打开 https 地址"
                      @click.stop
                    >
                      https
                    </a>
                  </span>

                  <template v-if="manageMode">
                    <button class="tool-btn" type="button" title="编辑" aria-label="编辑" @click="openEdit(site)">
                      <svg viewBox="0 0 20 20" aria-hidden="true">
                        <path
                          d="M4 16h3l8.5-8.5a1.8 1.8 0 0 0-2.5-2.5L4.5 13.5 4 16Z"
                          fill="none"
                          stroke="currentColor"
                          stroke-width="1.6"
                          stroke-linejoin="round"
                        />
                      </svg>
                    </button>
                    <button
                      class="tool-btn danger"
                      type="button"
                      title="删除"
                      aria-label="删除"
                      @click="removeSite(site)"
                    >
                      <svg viewBox="0 0 20 20" aria-hidden="true">
                        <path
                          d="M5 6h10M8 6V4.5h4V6M6.5 6l.6 9h5.8l.6-9"
                          fill="none"
                          stroke="currentColor"
                          stroke-width="1.6"
                          stroke-linecap="round"
                          stroke-linejoin="round"
                        />
                      </svg>
                    </button>
                  </template>
                </div>
              </div>
            </div>
          </section>

          <div v-if="!visibleGroups.length" class="empty-state">
            <span class="state-icon">＋</span>
            <p>{{ sites.length ? '这个分类下还没有站点' : '还没有添加任何网站' }}</p>
            <button v-if="manageMode" class="retry-btn" type="button" @click="openAdd(0)">添加网站</button>
            <router-link v-else to="/login" class="retry-btn">进入后台添加</router-link>
          </div>
        </template>
        </main>

        <aside
          v-if="visibleWidgets.length"
          class="widget-rail"
          aria-label="首页小组件"
          @pointerdown="onWidgetPointerDown"
        >
          <div
            v-for="key in visibleWidgets"
            :key="key"
            class="widget-slot"
            :data-widget-key="key"
            :class="{
              'drag-source': widgetDragKey === key,
              'drop-before': widgetDropKey === key && widgetDropPos === 'before',
              'drop-after': widgetDropKey === key && widgetDropPos === 'after'
            }"
          >
            <WeatherWidget
              v-if="key === 'weather'"
              :city="settings.weatherCity"
              :theme="theme"
            />
            <SystemBoard v-else-if="key === 'system'" :enabled="true" :theme="theme" />
            <DiskWidget v-else-if="key === 'disk'" :theme="theme" />

            <span class="widget-grip" aria-hidden="true">
              <svg viewBox="0 0 16 16" fill="currentColor">
                <circle cx="5.5" cy="4" r="1.25" />
                <circle cx="10.5" cy="4" r="1.25" />
                <circle cx="5.5" cy="8" r="1.25" />
                <circle cx="10.5" cy="8" r="1.25" />
                <circle cx="5.5" cy="12" r="1.25" />
                <circle cx="10.5" cy="12" r="1.25" />
              </svg>
            </span>
          </div>
        </aside>

        <footer class="home-footer">
          <span>{{ settings.footer || 'NavHub · 简单好用的个人导航' }}</span>
          <span class="footer-meta">
            {{ sites.length }} 个站点 · {{ netModeResolved() === 'lan' ? '内网访问' : '外网访问' }} · 本地部署
            <template v-if="appVersion"> · v{{ appVersion }}</template>
          </span>
        </footer>
    </div>

    <SiteFormModal
      v-if="modalOpen"
      :categories="categories"
      :site="editingSite"
      :default-category-id="defaultCategoryId"
      :prefill-url="prefillUrl"
      @close="closeModal"
      @saved="onSaved"
    />

    <DiscoveryModal
      v-if="discoveryOpen"
      :categories="categories"
      @close="discoveryOpen = false"
      @done="onDiscovered"
    />

    <!-- 首次使用引导 -->
    <div v-if="showGuide" class="guide-mask" @click.self="dismissGuide">
      <div class="guide-card" role="dialog" aria-label="首次使用引导">
        <h3>欢迎使用 {{ settings.title || 'NavHub' }}</h3>
        <p class="guide-sub">三步把常用服务收进一个页面</p>
        <ol class="guide-steps">
          <li>
            <b>进入管理模式</b>
            <span>点右上角铅笔图标（需先登录后台），或直接进后台上传 / 导入</span>
          </li>
          <li>
            <b>添加导航卡片</b>
            <span>手动添加、把链接拖到页面上，或在编辑模式点「发现服务」自动识别容器与端口</span>
          </li>
          <li>
            <b>按需打开增强能力</b>
            <span>天气、系统状态板、访问密码、内外网切换、命令面板（Ctrl / ⌘ + K）</span>
          </li>
        </ol>
        <div class="guide-actions">
          <button class="btn ghost" type="button" @click="dismissGuide">以后再说</button>
          <button class="btn" type="button" @click="startFromGuide">
            {{ isAdmin ? '进入管理模式' : '去登录后台' }}
          </button>
        </div>
      </div>
    </div>

    <CommandPalette
      v-if="paletteOpen"
      :sites="paletteSites"
      :commands="paletteCommands"
      :theme="theme"
      @close="paletteOpen = false"
      @select-site="openSiteFromPalette"
      @run-command="runCommand"
    />

    <div v-if="toast" class="toast" :class="toastType">{{ toast }}</div>
  </div>
</template>

<script setup>
import { ref, computed, watch, onMounted, onUnmounted } from 'vue';
import { api, getToken } from '../api.js';
import SiteFormModal from '../components/SiteFormModal.vue';
import DiscoveryModal from './admin/DiscoveryModal.vue';
import WeatherWidget from '../components/WeatherWidget.vue';
import SystemBoard from '../components/SystemBoard.vue';
import DiskWidget from '../components/DiskWidget.vue';
import CommandPalette from '../components/CommandPalette.vue';
import { parseBookmarksHtml } from '../utils/bookmarks.js';
import { useDragSort } from '../composables/useDragSort.js';
import { useUser } from '../composables/useUser.js';

const loaded = ref(false);
const error = ref('');
const appVersion = ref('');
const settings = ref({
  title: '',
  footer: '',
  background: '',
  backgroundBlur: false,
  accent: '#38bdf8',
  weatherCity: '',
  weatherEnabled: true,
  systemBoard: true,
  diskEnabled: true
});
const categories = ref([]);
const sites = ref([]);
const engines = ref([]);
const brokenIcons = ref({});
const keyword = ref('');
const activeCategory = ref(0);
const activeEngineId = ref(Number(localStorage.getItem('navhub_engine')) || 0);
const bgImage = ref('');
const searchInput = ref(null);
const now = ref(new Date());
// 标题区时钟精确到秒，单独用一个 ref，避免每秒重绘整页（顶栏时钟与问候语仍按分钟更新）
const heroNow = ref(new Date());

// 主界面管理
const isAdmin = ref(false);
const { username, setUsername } = useUser();
const userInitial = computed(() => {
  const name = String(username.value || '管理员').trim();
  return name ? Array.from(name)[0].toUpperCase() : '管';
});
const manageMode = ref(false);
const modalOpen = ref(false);
const discoveryOpen = ref(false);
const editingSite = ref(null);
const defaultCategoryId = ref(0);
const importing = ref(false);
const toast = ref('');
const toastType = ref('success');
let toastTimer = null;

// 访问密码门禁
const accessRequired = ref(false);
const accessPassword = ref('');
const accessError = ref('');
const accessLoading = ref(false);

// 首次使用引导
const guideDismissed = ref(localStorage.getItem('navhub_guide_done') === '1');

// 命令面板
const paletteOpen = ref(false);

// 内外网切换（自动 → 内网 → 外网）
const NET_MODE_KEY = 'navhub_net';
const NET_MODES = ['auto', 'lan', 'wan'];
const netMode = ref(
  NET_MODES.includes(localStorage.getItem(NET_MODE_KEY)) ? localStorage.getItem(NET_MODE_KEY) : 'auto'
);

// 拖链接建卡
const prefillUrl = ref('');
const linkDragging = ref(false);

let clockTimer = null;

function showToast(message, type = 'success') {
  toast.value = message;
  toastType.value = type;
  window.clearTimeout(toastTimer);
  toastTimer = window.setTimeout(() => (toast.value = ''), 2600);
}

const pad = (n) => String(n).padStart(2, '0');

// 标题区时间：HH:MM:SS（24 小时制，补零）
const heroTime = computed(() => {
  const d = heroNow.value;
  return `${pad(d.getHours())}:${pad(d.getMinutes())}:${pad(d.getSeconds())}`;
});

// 标题区日期：2026 年 12 月 16 日 · 星期三
const heroDate = computed(() => {
  const d = heroNow.value;
  const weekday = new Intl.DateTimeFormat('zh-CN', { weekday: 'long' }).format(d);
  return `${d.getFullYear()} 年 ${d.getMonth() + 1} 月 ${d.getDate()} 日 · ${weekday}`;
});

const greeting = computed(() => {
  const hour = now.value.getHours();
  if (hour < 5) return '夜深了，注意休息';
  if (hour < 9) return '早上好，新的一天';
  if (hour < 12) return '上午好，欢迎回来';
  if (hour < 14) return '中午好，记得午休';
  if (hour < 18) return '下午好，欢迎回来';
  if (hour < 23) return '晚上好，欢迎回来';
  return '夜深了，注意休息';
});

// 首页外观偏好（只存本机，默认「背景自适应铺满 + 深色模式」；新键确保旧版 contain 偏好不会覆盖新的铺满默认值）
const BG_MODE_KEY = 'navhub_bgmode_v2';
const THEME_KEY = 'navhub_theme';
const bgMode = ref(localStorage.getItem(BG_MODE_KEY) === 'contain' ? 'contain' : 'overlay');
const theme = ref(localStorage.getItem(THEME_KEY) === 'light' ? 'light' : 'dark');

function toggleBgMode() {
  bgMode.value = bgMode.value === 'contain' ? 'overlay' : 'contain';
  localStorage.setItem(BG_MODE_KEY, bgMode.value);
}

function toggleTheme() {
  theme.value = theme.value === 'light' ? 'dark' : 'light';
  localStorage.setItem(THEME_KEY, theme.value);
}

const bgStyle = computed(() => {
  if (!bgImage.value) return {};
  // 完整显示整张图片模式只放纯图片（不叠色调渐变），仍按 cover 等比缩放铺满窗口
  if (bgMode.value === 'contain') {
    return { backgroundImage: `url(${JSON.stringify(bgImage.value)})` };
  }
  const tint =
    theme.value === 'light'
      ? 'linear-gradient(180deg, rgba(248, 250, 252, .22), rgba(248, 250, 252, .5))'
      : 'linear-gradient(180deg, rgba(5, 10, 22, .16), rgba(5, 10, 22, .42))';
  return { backgroundImage: `${tint}, url(${JSON.stringify(bgImage.value)})` };
});

const accentVars = computed(() => {
  const color = /^#[0-9a-fA-F]{6}$/.test(settings.value.accent || '') ? settings.value.accent : '#38bdf8';
  const r = parseInt(color.slice(1, 3), 16);
  const g = parseInt(color.slice(3, 5), 16);
  const b = parseInt(color.slice(5, 7), 16);
  return { '--accent': color, '--accent-rgb': `${r}, ${g}, ${b}` };
});

/* ---------- 内外网切换 + 有效地址 ---------- */

function isPrivateHost(host) {
  if (!host) return false;
  const value = String(host).toLowerCase();
  if (value === 'localhost' || value === '::1' || value === '[::1]' || value.endsWith('.local')) return true;
  if (/^127\./.test(value) || /^10\./.test(value) || /^192\.168\./.test(value)) return true;
  if (/^172\.(1[6-9]|2\d|3[01])\./.test(value)) return true;
  if (/^f[cd][0-9a-f]{2}:/i.test(value) || /^fe80:/i.test(value)) return true;
  return false;
}

function netModeResolved() {
  if (netMode.value === 'lan' || netMode.value === 'wan') return netMode.value;
  return isPrivateHost(location.hostname) ? 'lan' : 'wan';
}

const netModeLabel = computed(() => {
  if (netMode.value === 'lan') return '仅内网';
  if (netMode.value === 'wan') return '仅外网';
  return `自动（当前${netModeResolved() === 'lan' ? '内网' : '外网'}）`;
});

const netModeTitle = computed(() => `网络：${netModeLabel.value}，点击切换（自动 / 仅内网 / 仅外网）`);

function cycleNetMode() {
  const next = NET_MODES[(NET_MODES.indexOf(netMode.value) + 1) % NET_MODES.length];
  netMode.value = next;
  localStorage.setItem(NET_MODE_KEY, next);
  showToast(`网络模式：${netModeLabel.value}`);
}

function effectiveUrl(site) {
  return netModeResolved() === 'lan' && site.lan_url ? site.lan_url : site.url;
}

function isUsingLan(site) {
  return netModeResolved() === 'lan' && !!site.lan_url;
}

/* ---------- 拖拽排序：卡片 + 分组 ---------- */

function siteByKey(key) {
  return sites.value.find((site) => String(site.id) === String(key));
}

const {
  draggingKey: cardDragKey,
  dropKey: cardDropKey,
  dropPos: cardDropPos,
  onPointerDown: cardPointerDown
} = useDragSort({
  canDrop: (fromKey, toKey) => {
    const from = siteByKey(fromKey);
    const over = siteByKey(toKey);
    return !!from && !!over && from.category_id === over.category_id;
  },
  onReorder: async (fromKey, toKey, pos) => {
    const from = siteByKey(fromKey);
    const over = siteByKey(toKey);
    if (!from || !over || from.category_id !== over.category_id) return;
    const list = sites.value.filter((site) => site.category_id === from.category_id).slice();
    const index = list.findIndex((site) => site.id === from.id);
    if (index < 0) return;
    list.splice(index, 1);
    const target = list.findIndex((site) => site.id === over.id);
    if (target < 0) return;
    list.splice(target + (pos === 'after' ? 1 : 0), 0, from);
    try {
      await api.reorderSites(from.category_id, list.map((item) => item.id));
      await load(true);
    } catch (err) {
      showToast(err.message, 'error');
    }
  }
});

const {
  draggingKey: groupDragKey,
  dropKey: groupDropKey,
  dropPos: groupDropPos,
  onPointerDown: groupPointerDown
} = useDragSort({
  rowSelector: '[data-group-key]',
  handleSelector: '[data-group-handle]',
  keyAttr: 'groupKey',
  onReorder: async (fromKey, toKey, pos) => {
    const list = categories.value.slice();
    const index = list.findIndex((cat) => String(cat.id) === String(fromKey));
    if (index < 0) return;
    const [moved] = list.splice(index, 1);
    const target = list.findIndex((cat) => String(cat.id) === String(toKey));
    if (target < 0) return;
    list.splice(target + (pos === 'after' ? 1 : 0), 0, moved);
    try {
      await api.reorderCategories(list.map((cat) => cat.id));
      await load(true);
    } catch (err) {
      showToast(err.message, 'error');
    }
  }
});

/* ---------- 首页小组件：独立开关 + 拖动排序 ---------- */

const WIDGET_ORDER_KEY = 'navhub_widget_order';
const WIDGET_KEYS = ['weather', 'system', 'disk'];

function readWidgetOrder() {
  try {
    const saved = JSON.parse(localStorage.getItem(WIDGET_ORDER_KEY) || 'null');
    if (Array.isArray(saved)) {
      const list = saved.filter((key) => WIDGET_KEYS.includes(key));
      for (const key of WIDGET_KEYS) if (!list.includes(key)) list.push(key);
      return list;
    }
  } catch {
    /* 忽略损坏的本地缓存 */
  }
  return WIDGET_KEYS.slice();
}

const widgetOrder = ref(readWidgetOrder());

const widgetEnabled = computed(() => ({
  weather: settings.value.weatherEnabled !== false && !!settings.value.weatherCity,
  system: settings.value.systemBoard !== false,
  disk: settings.value.diskEnabled !== false
}));

const visibleWidgets = computed(() => widgetOrder.value.filter((key) => widgetEnabled.value[key]));

const {
  draggingKey: widgetDragKey,
  dropKey: widgetDropKey,
  dropPos: widgetDropPos,
  onPointerDown: widgetPointerDown
} = useDragSort({
  rowSelector: '.widget-slot',
  handleSelector: '.widget-slot',
  keyAttr: 'widgetKey',
  axis: 'auto',
  threshold: 5,
  onReorder: (fromKey, toKey, pos) => {
    const list = widgetOrder.value.slice();
    const fromIndex = list.indexOf(fromKey);
    if (fromIndex < 0) return;
    const [moved] = list.splice(fromIndex, 1);
    const targetIndex = list.indexOf(toKey);
    if (targetIndex < 0) return;
    list.splice(targetIndex + (pos === 'after' ? 1 : 0), 0, moved);
    widgetOrder.value = list;
    try {
      localStorage.setItem(WIDGET_ORDER_KEY, JSON.stringify(list));
    } catch {
      /* localStorage 不可用时忽略 */
    }
  }
});

function onWidgetPointerDown(event) {
  // 小组件仅进入管理模式后才允许拖动排序，普通浏览状态下不拦截点击/滚动
  if (!manageMode.value) return;
  widgetPointerDown(event);
}

function onMainPointerDown(event) {
  if (!manageMode.value) return;
  cardPointerDown(event);
  groupPointerDown(event);
}

/* ---------- 拖链接建卡 ---------- */

function openAddWithUrl(url) {
  prefillUrl.value = url;
  editingSite.value = null;
  defaultCategoryId.value = activeCategory.value || (categories.value[0] && categories.value[0].id) || 0;
  modalOpen.value = true;
}

function hasLinkData(event) {
  const types = event.dataTransfer && event.dataTransfer.types;
  if (!types) return false;
  return Array.prototype.includes.call(types, 'text/uri-list') || Array.prototype.includes.call(types, 'text/plain');
}

function onDragOver(event) {
  if (!manageMode.value || !hasLinkData(event)) return;
  event.preventDefault();
  if (event.dataTransfer) event.dataTransfer.dropEffect = 'copy';
  linkDragging.value = true;
}

function onDragLeave(event) {
  if (!manageMode.value) return;
  if (!event.relatedTarget) linkDragging.value = false;
}

function onDropLink(event) {
  if (!manageMode.value) return;
  linkDragging.value = false;
  if (!hasLinkData(event)) return;
  event.preventDefault();
  const uriLine = (event.dataTransfer.getData('text/uri-list') || '')
    .split(/\r?\n/)
    .find((line) => /^https?:\/\//i.test(line.trim()));
  const text = (event.dataTransfer.getData('text/plain') || '').trim();
  const url = (uriLine || (/^https?:\/\//i.test(text) ? text : '')).trim();
  if (!url) return;
  openAddWithUrl(url);
}

/* ---------- 首次使用引导 ---------- */

const showGuide = computed(
  () => loaded.value && !error.value && !accessRequired.value && !guideDismissed.value && sites.value.length === 0
);

function dismissGuide() {
  guideDismissed.value = true;
  localStorage.setItem('navhub_guide_done', '1');
}

function startFromGuide() {
  dismissGuide();
  if (isAdmin.value) manageMode.value = true;
  else window.location.href = '/login';
}

/* ---------- 命令面板 ---------- */

const paletteSites = computed(() => {
  const names = new Map(categories.value.map((cat) => [cat.id, cat.name]));
  return sites.value.map((site) => ({ ...site, category_name: names.get(site.category_id) || '' }));
});

const paletteCommands = computed(() => [
  { key: 'add', label: '添加网站', hint: '新建一个导航卡片' },
  {
    key: 'manage',
    label: isAdmin.value ? (manageMode.value ? '退出管理模式' : '进入管理模式') : '登录管理后台',
    hint: '编辑卡片与分组'
  },
  { key: 'net', label: `切换网络模式（当前：${netModeLabel.value}）`, hint: '自动 / 仅内网 / 仅外网' },
  { key: 'theme', label: theme.value === 'light' ? '切换为深色模式' : '切换为浅色模式', hint: '外观' },
  { key: 'bg', label: bgMode.value === 'overlay' ? '背景改为完整显示整张图片' : '背景改为自适应铺满', hint: '外观' },
  { key: 'admin', label: '打开管理后台', hint: '/admin' }
]);

function openSiteFromPalette(site) {
  window.open(effectiveUrl(site), '_blank', 'noopener,noreferrer');
}

function runCommand(key) {
  if (key === 'add') openAdd(activeCategory.value || 0);
  else if (key === 'manage') {
    if (isAdmin.value) manageMode.value = !manageMode.value;
    else window.location.href = '/login';
  } else if (key === 'net') cycleNetMode();
  else if (key === 'theme') toggleTheme();
  else if (key === 'bg') toggleBgMode();
  else if (key === 'admin') window.location.href = '/admin';
}

/* ---------- 访问密码门禁 ---------- */

async function submitAccess() {
  if (!accessPassword.value) {
    accessError.value = '请输入访问密码';
    return;
  }
  accessLoading.value = true;
  accessError.value = '';
  try {
    await api.accessLogin(accessPassword.value);
    accessPassword.value = '';
    accessRequired.value = false;
    await load();
  } catch (err) {
    accessError.value = err.message || '访问密码不正确';
  } finally {
    accessLoading.value = false;
  }
}

const groupedSites = computed(() =>
  categories.value
    .map((cat) => ({
      ...cat,
      sites: sites.value.filter((site) => site.category_id === cat.id)
    }))
    .filter((cat) => cat.sites.length > 0)
);

const categoryPills = computed(() =>
  groupedSites.value.map((cat) => ({ id: cat.id, name: cat.name, count: cat.sites.length }))
);

const visibleGroups = computed(() => {
  if (!activeCategory.value) return groupedSites.value;
  return groupedSites.value.filter((cat) => cat.id === activeCategory.value);
});

const activeEngine = computed(
  () => engines.value.find((engine) => engine.id === activeEngineId.value) || engines.value[0]
);
const activeEngineName = computed(() => (activeEngine.value ? activeEngine.value.name : '搜索引擎'));
const searchPlaceholder = computed(() => `在 ${activeEngineName.value} 中搜索，按 / 聚焦`);

function initialOf(name) {
  return String(name || '?').trim().slice(0, 1).toUpperCase();
}

function hashName(name) {
  let hash = 0;
  const value = String(name || '');
  for (let i = 0; i < value.length; i += 1) hash = (hash * 31 + value.charCodeAt(i)) >>> 0;
  return hash;
}

function fallbackStyle(name) {
  const hash = hashName(name);
  const hue = hash % 360;
  const hue2 = (hue + 46) % 360;
  return {
    background: `linear-gradient(135deg, hsl(${hue} 72% 48%), hsl(${hue2} 70% 34%))`
  };
}

function hostOf(url) {
  try {
    return new URL(url).hostname.replace(/^www\./, '');
  } catch {
    return '';
  }
}

function doSearch() {
  const query = keyword.value.trim();
  if (!query || !activeEngine.value) return;
  const url = activeEngine.value.url.replaceAll('{query}', encodeURIComponent(query));
  const win = window.open(url, '_blank', 'noopener,noreferrer');
  if (win) win.opener = null;
}

function scrollToTop() {
  window.scrollTo({ top: 0, behavior: 'smooth' });
}

function focusSearch(event) {
  const target = event.target;
  const typing =
    target && (['INPUT', 'TEXTAREA', 'SELECT'].includes(target.tagName) || target.isContentEditable);
  const isSlash = event.key === '/' && !typing;
  const isCtrlK = (event.ctrlKey || event.metaKey) && String(event.key).toLowerCase() === 'k';

  // Ctrl/⌘+K 打开命令面板（面板打开后由面板自己处理关闭）
  if (isCtrlK) {
    if (paletteOpen.value) return;
    event.preventDefault();
    paletteOpen.value = true;
    return;
  }
  if (isSlash && engines.value.length) {
    event.preventDefault();
    searchInput.value?.focus();
    searchInput.value?.select();
  }
  if (event.key === 'Escape' && document.activeElement === searchInput.value) {
    keyword.value = '';
    searchInput.value?.blur();
  }
}

async function load(silent = false) {
  if (!silent) loaded.value = false;
  error.value = '';
  try {
    const data = await api.publicData();
    settings.value = {
      ...settings.value,
      ...data.settings,
      backgroundBlur: data.settings.backgroundBlur === '1' || data.settings.backgroundBlur === true,
      weatherEnabled: data.settings.weatherEnabled !== false,
      systemBoard: data.settings.systemBoard !== false,
      diskEnabled: data.settings.diskEnabled !== false
    };
    categories.value = data.categories;
    sites.value = data.sites;
    engines.value = data.searchEngines;
    appVersion.value = data.version || '';
    bgImage.value = data.settings.background || '';
    document.title = data.settings.title || 'NavHub 导航';

    if (!engines.value.some((engine) => engine.id === activeEngineId.value)) {
      activeEngineId.value = engines.value.length ? engines.value[0].id : 0;
    }
  } catch (err) {
    if (err && err.code === 'ACCESS_REQUIRED') {
      accessRequired.value = true;
      error.value = '';
    } else {
      error.value = err.message || '无法连接服务';
    }
  } finally {
    loaded.value = true;
  }
}

/* ---------- 主界面管理：新增 / 编辑 / 删除 / 导入收藏夹 ---------- */

function openAdd(categoryId) {
  prefillUrl.value = '';
  editingSite.value = null;
  defaultCategoryId.value =
    categoryId || activeCategory.value || (categories.value[0] && categories.value[0].id) || 0;
  modalOpen.value = true;
}

function openEdit(site) {
  prefillUrl.value = '';
  editingSite.value = site;
  defaultCategoryId.value = site.category_id || 0;
  modalOpen.value = true;
}

function closeModal() {
  modalOpen.value = false;
  editingSite.value = null;
  prefillUrl.value = '';
}

async function onSaved(message) {
  closeModal();
  showToast(message || '网站已保存');
  await load(true);
}

async function onDiscovered(message) {
  discoveryOpen.value = false;
  showToast(message || '服务发现完成');
  await load(true);
}

async function removeSite(site) {
  if (!window.confirm(`确定删除网站「${site.name}」吗？`)) return;
  try {
    await api.deleteSite(site.id);
    showToast('网站已删除');
    await load(true);
  } catch (err) {
    showToast(err.message, 'error');
  }
}

async function importBookmarks(event) {
  const file = event.target.files && event.target.files[0];
  if (!file) return;
  if (file.size > 20 * 1024 * 1024) {
    showToast('收藏夹文件不能超过 20MB', 'error');
    event.target.value = '';
    return;
  }
  importing.value = true;
  try {
    const html = await file.text();
    const parsed = parseBookmarksHtml(html);
    if (!parsed.categories.length) {
      throw new Error('没有在文件里找到可导入的书签');
    }
    const ok = window.confirm(
      `解析到 ${parsed.categories.length} 个文件夹、${parsed.total} 个书签。\n` +
        '导入采用合并方式：同名分类会合并，重复地址会跳过，不会覆盖现有网站。是否继续？'
    );
    if (!ok) return;
    const res = await api.importBookmarks(parsed.categories);
    showToast(`导入完成：新增 ${res.sites} 个网站、${res.categories} 个分类，跳过 ${res.skipped} 个重复项`);
    await load(true);
  } catch (err) {
    showToast(err.message || '导入失败', 'error');
  } finally {
    importing.value = false;
    event.target.value = '';
  }
}

async function checkAuth() {
  if (!getToken()) {
    isAdmin.value = false;
    return;
  }
  try {
    // silent：登录态失效时只关掉管理入口，不把普通访客踢到登录页
    const me = await api.me({ silent: true });
    if (me && me.username) setUsername(me.username);
    isAdmin.value = true;
  } catch {
    isAdmin.value = false;
  }
}

// 记住用户上次选择的搜索引擎
watch(activeEngineId, (id) => {
  if (id) localStorage.setItem('navhub_engine', String(id));
});

onMounted(() => {
  clockTimer = window.setInterval(() => {
    const next = new Date();
    // 标题区时钟需要秒级刷新；顶栏时钟和问候语仍只在分钟变化时更新，避免整页每秒重绘。
    heroNow.value = next;
    if (next.getMinutes() !== now.value.getMinutes()) now.value = next;
  }, 1000);
  window.addEventListener('keydown', focusSearch);
  load();
  checkAuth();
});

onUnmounted(() => {
  window.clearInterval(clockTimer);
  window.clearTimeout(toastTimer);
  window.removeEventListener('keydown', focusSearch);
});
</script>

<style scoped>
.home {
  --accent: #38bdf8;
  --accent-rgb: 56, 189, 248;
  position: relative;
  min-height: 100vh;
  overflow-x: hidden;
  color: #f8fafc;
  background: #050914;
}

/* 背景自适应铺满：按比例放大铺满整个视口（cover），任意屏幕比例都不留白、不变形 */
.bg-image {
  position: fixed;
  inset: 0;
  z-index: 0;
  background-color: #050914;
  background-repeat: no-repeat;
  background-size: cover;
  background-position: center;
  transform: scale(1.01);
  transition: filter 0.4s ease, transform 0.4s ease;
}

.home:not(.has-bg) .bg-image {
  background:
    radial-gradient(1000px 620px at 50% -12%, rgba(28, 78, 122, 0.5), transparent 70%),
    radial-gradient(900px 600px at 105% 10%, rgba(76, 29, 149, 0.25), transparent 65%),
    linear-gradient(180deg, #071120 0%, #050914 62%, #04070f 100%);
}

.home.bg-blur .bg-image {
  filter: blur(10px) saturate(0.92);
  transform: scale(1.07);
}

/* 背景「完整显示整张图片」模式：整张图等比缩放铺满窗口（cover），不叠加整块色调 */
.home.bg-contain .bg-image {
  background-size: cover;
  background-repeat: no-repeat;
  background-position: center;
  transform: scale(1.01);
}

.home.bg-contain.bg-blur .bg-image {
  transform: scale(1.07);
}

/* 完整显示时压暗层更轻，让整张图清晰可见；标题加深阴影保证可读 */
.home.bg-contain .bg-shade {
  background:
    linear-gradient(180deg, rgba(4, 8, 18, 0.34) 0%, rgba(4, 8, 18, 0.2) 46%, rgba(4, 7, 15, 0.52) 100%),
    radial-gradient(1100px 520px at 50% 0%, rgba(4, 8, 18, 0.02), rgba(4, 7, 15, 0.28));
}

.home.bg-contain .site-title {
  text-shadow:
    0 2px 18px rgba(0, 0, 0, 0.8),
    0 1px 3px rgba(0, 0, 0, 0.65);
}

.home.bg-contain .site-subtitle {
  color: rgba(241, 245, 249, 0.94);
  text-shadow: 0 1px 8px rgba(0, 0, 0, 0.75);
}

.bg-shade {
  position: fixed;
  inset: 0;
  z-index: 1;
  pointer-events: none;
  background:
    linear-gradient(180deg, rgba(4, 8, 18, 0.5) 0%, rgba(4, 8, 18, 0.68) 48%, rgba(4, 7, 15, 0.94) 100%),
    radial-gradient(1100px 520px at 50% 0%, rgba(4, 8, 18, 0.05), rgba(4, 7, 15, 0.62));
}

.ambient {
  position: fixed;
  z-index: 1;
  border-radius: 50%;
  pointer-events: none;
  filter: blur(92px);
  opacity: 0.34;
}

.ambient-a {
  width: 440px;
  height: 440px;
  top: -160px;
  left: 12%;
  background: rgba(var(--accent-rgb), 0.55);
}

.ambient-b {
  width: 380px;
  height: 380px;
  top: 80px;
  right: 4%;
  background: rgba(129, 92, 246, 0.4);
}

.shell {
  position: relative;
  z-index: 2;
  display: grid;
  grid-template-columns: minmax(0, 1fr) 264px;
  grid-template-rows: auto auto 1fr auto;
  grid-template-areas:
    'topbar topbar'
    'hero rail'
    'main rail'
    'footer footer';
  column-gap: 24px;
  width: 100%;
  min-height: 100vh;
  padding: 0 clamp(16px, 2vw, 40px);
}

.topbar {
  grid-area: topbar;
  display: flex;
  align-items: center;
  justify-content: space-between;
  height: 72px;
  flex-shrink: 0;
}

.brand {
  display: inline-flex;
  align-items: center;
  gap: 10px;
  color: #f8fafc;
}

.brand-mark {
  display: grid;
  place-items: center;
  width: 34px;
  height: 34px;
  border-radius: 10px;
  overflow: hidden;
  flex-shrink: 0;
  box-shadow: 0 6px 22px -6px rgba(var(--accent-rgb), 0.8);
}

.brand-mark img {
  width: 100%;
  height: 100%;
  display: block;
  object-fit: contain;
}

.brand-name {
  font-size: 14px;
  font-weight: 700;
  letter-spacing: 0.16em;
  text-transform: uppercase;
  color: rgba(248, 250, 252, 0.92);
}

.topbar-right {
  display: flex;
  align-items: center;
  gap: 14px;
}

/* 顶栏用户信息区（仅登录管理员可见，仅展示头像和用户名；改用户名在后台系统设置） */
.user-box {
  display: flex;
  align-items: center;
  gap: 8px;
  height: 36px;
  padding: 0 10px 0 8px;
  border: 1px solid rgba(255, 255, 255, 0.12);
  border-radius: 10px;
  background: rgba(255, 255, 255, 0.05);
  backdrop-filter: blur(10px);
}

.user-avatar {
  display: grid;
  place-items: center;
  width: 24px;
  height: 24px;
  flex-shrink: 0;
  border-radius: 50%;
  color: #e0f2fe;
  background: rgba(var(--accent-rgb), 0.24);
  font-size: 12px;
  font-weight: 600;
}

.user-name {
  max-width: 120px;
  overflow: hidden;
  color: rgba(248, 250, 252, 0.88);
  font-size: 13px;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.icon-btn {
  display: grid;
  place-items: center;
  width: 36px;
  height: 36px;
  border: 1px solid rgba(255, 255, 255, 0.12);
  border-radius: 10px;
  color: rgba(248, 250, 252, 0.72);
  background: rgba(255, 255, 255, 0.05);
  backdrop-filter: blur(10px);
  transition: all 0.18s ease;
}

.icon-btn svg {
  width: 18px;
  height: 18px;
}

.icon-btn:hover {
  color: #fff;
  border-color: rgba(var(--accent-rgb), 0.5);
  background: rgba(var(--accent-rgb), 0.14);
}

/* 主体分栏：左侧导航内容自适应，右侧为小组件预留固定列宽 */
.main {
  grid-area: main;
  min-width: 0;
  padding: 8px 0;
}

/* 首屏区域：置于页面最上方并水平居中，纵向间距随视口高度自适应 */
.hero {
  grid-area: hero;
  grid-column: 1 / -1;
  position: relative;
  z-index: 1;
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: flex-start;
  width: 100%;
  padding: clamp(22px, 4.2vh, 48px) 0 clamp(18px, 3vh, 32px);
  text-align: center;
  pointer-events: none;
}

.hero > * {
  pointer-events: auto;
}

/* 首页小组件：最右侧竖向叠放，仅管理模式可整卡拖动调整顺序 */
.widget-rail {
  grid-area: rail;
  align-self: start;
  position: sticky;
  top: 20px;
  z-index: 4;
  display: flex;
  flex-direction: column;
  gap: 14px;
  width: 100%;
  max-height: calc(100vh - 40px);
  padding: 2px 2px 4px 0;
  overflow-x: hidden;
  overflow-y: auto;
  scrollbar-width: thin;
  scrollbar-color: rgba(148, 163, 184, 0.35) transparent;
}

.widget-slot {
  position: relative;
  flex: 0 0 auto;
  width: 100%;
  max-width: 100%;
  cursor: default;
  transition: opacity 0.15s ease;
}

.home.managing .widget-slot {
  cursor: grab;
  touch-action: none;
}

.home.managing .widget-slot:active {
  cursor: grabbing;
}

.widget-slot.drag-source {
  opacity: 0.45;
}

.widget-slot.drop-before::before,
.widget-slot.drop-after::after {
  content: '';
  position: absolute;
  right: 4px;
  left: 4px;
  z-index: 4;
  height: 2px;
  border-radius: 2px;
  background: var(--accent);
  box-shadow: 0 0 10px rgba(var(--accent-rgb), 0.7);
  pointer-events: none;
}

.widget-slot.drop-before::before {
  top: -8px;
}

.widget-slot.drop-after::after {
  bottom: -8px;
}

.widget-grip {
  position: absolute;
  top: 8px;
  right: 8px;
  z-index: 3;
  display: grid;
  place-items: center;
  width: 18px;
  height: 18px;
  border: 1px solid rgba(255, 255, 255, 0.16);
  border-radius: 50%;
  color: rgba(226, 232, 240, 0.55);
  background: rgba(8, 14, 28, 0.85);
  opacity: 0;
  pointer-events: none;
  transition: opacity 0.15s ease, color 0.15s ease;
}

.widget-grip svg {
  width: 11px;
  height: 11px;
}

.home.managing .widget-slot .widget-grip {
  opacity: 0.55;
}

.home.managing .widget-slot:hover .widget-grip {
  opacity: 1;
  color: #fff;
}

.icon-btn.active {
  color: #04111f;
  border-color: transparent;
  background: var(--accent);
}

.manage-bar {
  display: flex;
  align-items: center;
  gap: 10px;
  flex-wrap: wrap;
  width: max-content;
  max-width: 100%;
  margin: 0 auto 16px;
  padding: 8px 12px;
  border: 1px dashed rgba(var(--accent-rgb), 0.4);
  border-radius: 14px;
  background: rgba(var(--accent-rgb), 0.07);
}

.manage-btn {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  padding: 7px 14px;
  border: 1px solid rgba(255, 255, 255, 0.14);
  border-radius: 9px;
  color: rgba(248, 250, 252, 0.86);
  background: rgba(255, 255, 255, 0.06);
  font-family: inherit;
  font-size: 13px;
  cursor: pointer;
  transition: all 0.16s ease;
}

.manage-btn:hover {
  color: #fff;
  border-color: rgba(var(--accent-rgb), 0.5);
  background: rgba(var(--accent-rgb), 0.16);
}

.manage-btn.primary {
  color: #04111f;
  border-color: transparent;
  background: var(--accent);
  font-weight: 600;
}

.manage-btn.primary:hover {
  filter: brightness(1.08);
}

.manage-tip {
  color: rgba(226, 232, 240, 0.45);
  font-size: 12px;
}

.greeting {
  display: inline-flex;
  align-items: center;
  gap: 8px;
  padding: 7px 14px;
  border: 1px solid rgba(255, 255, 255, 0.1);
  border-radius: 999px;
  color: rgba(226, 232, 240, 0.78);
  background: rgba(255, 255, 255, 0.045);
  backdrop-filter: blur(12px);
  font-size: 12.5px;
  letter-spacing: 0.02em;
}

.greeting-dot {
  width: 6px;
  height: 6px;
  border-radius: 50%;
  background: var(--accent);
  box-shadow: 0 0 10px rgba(var(--accent-rgb), 0.9);
  animation: breathe 2.6s ease-in-out infinite;
}

.site-title {
  margin-top: clamp(12px, 2vh, 18px);
  font-size: clamp(34px, 4.4vw, 52px);
  font-weight: 700;
  line-height: 1.14;
  letter-spacing: 0.04em;
  font-variant-numeric: tabular-nums;
  color: #fff;
  text-shadow: 0 10px 40px rgba(0, 0, 0, 0.55);
}

.site-subtitle {
  margin-top: clamp(8px, 1.4vh, 12px);
  font-size: clamp(12.5px, 1.05vw, 14px);
  letter-spacing: 0.08em;
  color: rgba(226, 232, 240, 0.5);
}

.search-box {
  display: flex;
  align-items: center;
  width: 100%;
  max-width: 720px;
  height: 60px;
  margin: clamp(22px, 3.6vh, 34px) auto 0;
  padding: 0 8px 0 18px;
  border: 1px solid rgba(255, 255, 255, 0.16);
  border-radius: 18px;
  background: rgba(15, 23, 42, 0.62);
  backdrop-filter: blur(22px) saturate(1.15);
  box-shadow:
    0 22px 50px -22px rgba(0, 0, 0, 0.85),
    inset 0 1px 0 rgba(255, 255, 255, 0.06);
  transition: border-color 0.2s ease, box-shadow 0.2s ease, background 0.2s ease;
}

.search-box:focus-within {
  border-color: rgba(var(--accent-rgb), 0.6);
  background: rgba(15, 23, 42, 0.82);
  box-shadow:
    0 26px 60px -24px rgba(0, 0, 0, 0.9),
    0 0 0 4px rgba(var(--accent-rgb), 0.1);
}

.engine-picker {
  position: relative;
  display: flex;
  align-items: center;
  flex-shrink: 0;
}

.engine-picker select {
  max-width: 108px;
  padding: 8px 24px 8px 2px;
  border: 0;
  outline: 0;
  color: rgba(248, 250, 252, 0.92);
  background: transparent;
  font-family: inherit;
  font-size: 14px;
  font-weight: 600;
  cursor: pointer;
  appearance: none;
}

.engine-picker option {
  color: #0f172a;
  background: #f8fafc;
}

.engine-chevron {
  position: absolute;
  right: 4px;
  width: 14px;
  height: 14px;
  color: rgba(226, 232, 240, 0.45);
  pointer-events: none;
}

.search-divider {
  width: 1px;
  height: 22px;
  margin: 0 6px 0 12px;
  background: rgba(255, 255, 255, 0.14);
  flex-shrink: 0;
}

.search-input {
  flex: 1;
  min-width: 0;
  height: 100%;
  padding: 0 10px;
  border: 0;
  outline: 0;
  color: #fff;
  background: transparent;
  font-family: inherit;
  font-size: 15px;
}

.search-input::placeholder {
  color: rgba(226, 232, 240, 0.38);
}

.search-input::-webkit-search-cancel-button {
  display: none;
}

.key-hint {
  flex-shrink: 0;
  margin-right: 12px;
  padding: 2px 7px;
  border: 1px solid rgba(255, 255, 255, 0.13);
  border-radius: 6px;
  color: rgba(226, 232, 240, 0.38);
  background: rgba(255, 255, 255, 0.04);
  font-family: inherit;
  font-size: 11px;
}

.search-btn {
  display: grid;
  place-items: center;
  flex-shrink: 0;
  width: 44px;
  height: 44px;
  border: 0;
  border-radius: 13px;
  color: #04111f;
  background: var(--accent);
  cursor: pointer;
  transition: transform 0.16s ease, filter 0.16s ease;
}

.search-btn svg {
  width: 20px;
  height: 20px;
}

.search-btn:hover {
  filter: brightness(1.08);
  transform: translateY(-1px);
}

.search-btn:active {
  transform: translateY(0);
}

.filters {
  position: sticky;
  top: 12px;
  z-index: 20;
  display: flex;
  gap: 6px;
  width: max-content;
  max-width: 100%;
  margin: 0 auto 30px;
  padding: 6px;
  overflow-x: auto;
  border: 1px solid rgba(255, 255, 255, 0.09);
  border-radius: 999px;
  background: rgba(8, 14, 28, 0.6);
  backdrop-filter: blur(20px) saturate(1.1);
  box-shadow: 0 12px 34px -18px rgba(0, 0, 0, 0.9);
  scrollbar-width: none;
}

.hero .filters {
  margin: clamp(14px, 2.2vh, 22px) auto 0;
}

.filters::-webkit-scrollbar {
  display: none;
}

.filter-pill {
  display: inline-flex;
  align-items: center;
  gap: 7px;
  flex-shrink: 0;
  padding: 7px 13px;
  border: 1px solid transparent;
  border-radius: 999px;
  color: rgba(226, 232, 240, 0.58);
  background: transparent;
  font-family: inherit;
  font-size: 13px;
  cursor: pointer;
  transition: all 0.17s ease;
}

.filter-pill:hover {
  color: #fff;
  background: rgba(255, 255, 255, 0.07);
}

.filter-pill.active {
  color: #fff;
  border-color: rgba(var(--accent-rgb), 0.28);
  background: rgba(var(--accent-rgb), 0.16);
}

.pill-count {
  padding: 0 5px;
  border-radius: 999px;
  color: rgba(226, 232, 240, 0.42);
  background: rgba(255, 255, 255, 0.07);
  font-size: 10.5px;
  line-height: 17px;
  font-variant-numeric: tabular-nums;
}

.filter-pill.active .pill-count {
  color: rgba(248, 250, 252, 0.84);
  background: rgba(var(--accent-rgb), 0.24);
}

.nav-group {
  margin-bottom: 34px;
}

.group-head {
  display: flex;
  align-items: center;
  gap: 10px;
  margin-bottom: 14px;
  padding: 0 2px;
}

.group-head h2 {
  font-size: 15px;
  font-weight: 600;
  letter-spacing: 0.055em;
  color: rgba(248, 250, 252, 0.92);
}

.group-count {
  font-size: 11px;
  color: rgba(226, 232, 240, 0.38);
  font-variant-numeric: tabular-nums;
}

.group-line {
  flex: 1;
  height: 1px;
  margin-left: 4px;
  background: linear-gradient(90deg, rgba(255, 255, 255, 0.13), rgba(255, 255, 255, 0));
}

.site-grid {
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(248px, 1fr));
  gap: 12px;
}

.site-item {
  position: relative;
}

.card-tools {
  position: absolute;
  top: 8px;
  right: 8px;
  z-index: 2;
  display: flex;
  align-items: center;
  gap: 5px;
  opacity: 0;
  transition: opacity 0.18s ease;
}

.site-item:hover .card-tools,
.site-item:focus-within .card-tools,
.home.managing .card-tools {
  opacity: 1;
}

.tool-btn {
  display: grid;
  place-items: center;
  width: 26px;
  height: 26px;
  border: 1px solid rgba(255, 255, 255, 0.16);
  border-radius: 8px;
  color: rgba(248, 250, 252, 0.82);
  background: rgba(8, 14, 28, 0.86);
  cursor: pointer;
  transition: all 0.15s ease;
}

.tool-btn svg {
  width: 15px;
  height: 15px;
}

.tool-btn:hover {
  color: #fff;
  border-color: rgba(var(--accent-rgb), 0.55);
  background: rgba(var(--accent-rgb), 0.22);
}

.tool-btn.danger:hover {
  color: #fecaca;
  border-color: rgba(248, 113, 113, 0.6);
  background: rgba(248, 113, 113, 0.22);
}

.proto-switch {
  display: inline-flex;
  overflow: hidden;
  border: 1px solid rgba(255, 255, 255, 0.14);
  border-radius: 8px;
  background: rgba(8, 14, 28, 0.86);
}

.proto-btn {
  padding: 3px 7px;
  color: rgba(226, 232, 240, 0.72);
  font-size: 10.5px;
  letter-spacing: 0.02em;
  text-decoration: none;
}

.proto-btn + .proto-btn {
  border-left: 1px solid rgba(255, 255, 255, 0.1);
}

.proto-btn:hover {
  color: #fff;
  background: rgba(var(--accent-rgb), 0.24);
}

.group-add {
  display: grid;
  place-items: center;
  width: 22px;
  height: 22px;
  border: 1px solid rgba(var(--accent-rgb), 0.4);
  border-radius: 7px;
  color: var(--accent);
  background: rgba(var(--accent-rgb), 0.1);
  font-size: 13px;
  line-height: 1;
  cursor: pointer;
  transition: all 0.15s ease;
}

.group-add:hover {
  color: #04111f;
  background: var(--accent);
}

@media (hover: none) {
  .card-tools {
    opacity: 1;
  }
}

.site-card {
  position: relative;
  display: flex;
  align-items: center;
  gap: 13px;
  min-height: 78px;
  padding: 14px;
  overflow: hidden;
  border: 1px solid rgba(255, 255, 255, 0.075);
  border-radius: 16px;
  color: inherit;
  background: rgba(15, 23, 42, 0.55);
  backdrop-filter: blur(14px) saturate(1.05);
  box-shadow: inset 0 1px 0 rgba(255, 255, 255, 0.035);
  animation: card-in 0.48s cubic-bezier(0.22, 1, 0.36, 1) both;
  animation-delay: calc(var(--i, 0) * 28ms);
  transition:
    transform 0.2s cubic-bezier(0.22, 1, 0.36, 1),
    border-color 0.2s ease,
    background 0.2s ease,
    box-shadow 0.2s ease;
}

.site-card::after {
  content: '';
  position: absolute;
  inset: 0;
  border-radius: inherit;
  background: radial-gradient(340px 120px at 50% 0%, rgba(var(--accent-rgb), 0.18), transparent 72%);
  opacity: 0;
  pointer-events: none;
  transition: opacity 0.2s ease;
}

.site-card:hover {
  transform: translateY(-3px);
  border-color: rgba(var(--accent-rgb), 0.38);
  background: rgba(20, 30, 52, 0.82);
  box-shadow:
    0 20px 44px -22px rgba(0, 0, 0, 0.9),
    0 0 0 1px rgba(var(--accent-rgb), 0.08);
}

.site-card:hover::after {
  opacity: 1;
}

.site-icon {
  position: relative;
  display: grid;
  place-items: center;
  flex-shrink: 0;
  width: 48px;
  height: 48px;
  overflow: hidden;
  border-radius: 13px;
  background: rgba(255, 255, 255, 0.08);
  box-shadow: inset 0 0 0 1px rgba(255, 255, 255, 0.08);
}

.site-icon img {
  position: absolute;
  inset: 0;
  width: 100%;
  height: 100%;
  object-fit: cover;
  background: #fff;
}

.icon-fallback {
  display: grid;
  place-items: center;
  width: 100%;
  height: 100%;
  color: rgba(255, 255, 255, 0.96);
  font-size: 20px;
  font-weight: 700;
  text-shadow: 0 1px 2px rgba(0, 0, 0, 0.22);
}

.site-body {
  display: flex;
  flex: 1;
  flex-direction: column;
  gap: 4px;
  min-width: 0;
}

.site-name {
  overflow: hidden;
  color: rgba(248, 250, 252, 0.94);
  font-size: 14.5px;
  font-weight: 600;
  line-height: 1.35;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.site-desc {
  overflow: hidden;
  color: rgba(226, 232, 240, 0.42);
  font-size: 12px;
  line-height: 1.4;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.site-arrow {
  display: grid;
  place-items: center;
  flex-shrink: 0;
  width: 24px;
  height: 24px;
  color: rgba(226, 232, 240, 0.34);
  opacity: 0;
  transform: translate(-3px, 3px);
  transition: all 0.2s ease;
}

.site-arrow svg {
  width: 16px;
  height: 16px;
}

.site-card:hover .site-arrow {
  color: var(--accent);
  opacity: 1;
  transform: translate(0, 0);
}

.loading-state,
.error-state,
.empty-state {
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  gap: 14px;
  min-height: 260px;
  color: rgba(226, 232, 240, 0.5);
  font-size: 14px;
}

.loader {
  width: 26px;
  height: 26px;
  border: 2px solid rgba(255, 255, 255, 0.15);
  border-top-color: var(--accent);
  border-radius: 50%;
  animation: spin 0.8s linear infinite;
}

.state-icon {
  display: grid;
  place-items: center;
  width: 44px;
  height: 44px;
  border: 1px solid rgba(255, 255, 255, 0.12);
  border-radius: 50%;
  color: rgba(248, 250, 252, 0.72);
  background: rgba(255, 255, 255, 0.05);
  font-size: 20px;
}

.retry-btn {
  display: inline-block;
  padding: 8px 16px;
  border: 1px solid rgba(var(--accent-rgb), 0.38);
  border-radius: 9px;
  color: var(--accent);
  background: rgba(var(--accent-rgb), 0.1);
  font-family: inherit;
  font-size: 13px;
  cursor: pointer;
  transition: all 0.17s ease;
}

.retry-btn:hover {
  color: #04111f;
  background: var(--accent);
}

.home-footer {
  grid-area: footer;
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 16px;
  width: 100%;
  margin-top: 26px;
  padding: 22px 2px 26px;
  border-top: 1px solid rgba(255, 255, 255, 0.075);
  color: rgba(226, 232, 240, 0.32);
  font-size: 12px;
}

.footer-meta {
  flex-shrink: 0;
  font-variant-numeric: tabular-nums;
}

@keyframes breathe {
  0%,
  100% {
    opacity: 0.65;
    transform: scale(0.86);
  }
  50% {
    opacity: 1;
    transform: scale(1.1);
  }
}

@keyframes card-in {
  from {
    opacity: 0;
    transform: translateY(10px);
  }
  to {
    opacity: 1;
    transform: translateY(0);
  }
}

@keyframes spin {
  to {
    transform: rotate(360deg);
  }
}

@media (max-width: 1360px) {
  .search-box {
    max-width: 620px;
  }
}

@media (max-width: 1230px) {
  .shell {
    display: flex;
    flex-direction: column;
  }

  .hero {
    order: 1;
    width: 100%;
    min-height: 0;
    padding: clamp(22px, 4vh, 38px) 0 22px;
  }

  .widget-rail {
    order: 2;
    position: static;
    flex-direction: row;
    flex-wrap: wrap;
    align-items: flex-start;
    justify-content: center;
    gap: 12px;
    width: 100%;
    max-height: none;
    margin: 0 0 22px;
    padding: 0;
    overflow: visible;
  }

  .widget-slot {
    width: min(260px, 100%);
  }

  .widget-slot.drop-before::before,
  .widget-slot.drop-after::after {
    top: 4px;
    right: auto;
    bottom: 4px;
    left: auto;
    width: 2px;
    height: auto;
  }

  .widget-slot.drop-before::before {
    left: -7px;
  }

  .widget-slot.drop-after::after {
    right: -7px;
  }

  .main {
    order: 3;
    width: 100%;
    padding: 0;
  }

  .home-footer {
    order: 4;
    margin-top: 4px;
  }
}

@media (max-width: 760px) {
  .shell {
    padding: 0 16px;
  }

  .topbar {
    height: 64px;
  }

  .hero {
    padding: clamp(20px, 4vw, 28px) 0 20px;
  }

  .topbar-right {
    gap: 8px;
  }

  .user-box {
    gap: 6px;
    padding: 0 8px 0 6px;
  }

  .user-name {
    max-width: 72px;
  }

  .site-subtitle {
    font-size: 12.5px;
  }

  .search-box {
    height: 56px;
    margin-top: 22px;
    padding-left: 14px;
    border-radius: 16px;
  }

  .engine-picker select {
    max-width: 84px;
    font-size: 13px;
  }

  .search-divider {
    margin-left: 8px;
  }

  .search-input {
    font-size: 14px;
  }

  .key-hint {
    display: none;
  }

  .search-btn {
    width: 42px;
    height: 42px;
  }

  .filters {
    top: 8px;
    width: 100%;
    margin-bottom: 24px;
    border-radius: 14px;
  }

  .filter-pill {
    padding: 7px 11px;
    font-size: 12.5px;
  }

  .site-grid {
    grid-template-columns: 1fr;
    gap: 10px;
  }

  .site-card {
    min-height: 72px;
    padding: 12px;
  }

  .site-icon {
    width: 44px;
    height: 44px;
    border-radius: 12px;
  }

  .site-arrow {
    opacity: 0.55;
    transform: none;
  }

  .home-footer {
    flex-direction: column;
    align-items: flex-start;
    gap: 6px;
    padding-bottom: 20px;
  }
}

@media (max-width: 600px) {
  .filters {
    flex-wrap: wrap;
    justify-content: center;
    overflow-x: visible;
    border-radius: 16px;
  }

  .widget-rail {
    flex-direction: column;
    align-items: center;
    gap: 12px;
    margin-bottom: 20px;
  }

  .widget-slot {
    width: 100%;
    max-width: 420px;
  }

  .widget-slot.drop-before::before,
  .widget-slot.drop-after::after {
    top: auto;
    right: 4px;
    bottom: auto;
    left: 4px;
    width: auto;
    height: 2px;
  }

  .widget-slot.drop-before::before {
    top: -7px;
  }

  .widget-slot.drop-after::after {
    bottom: -7px;
  }
}

@media (max-width: 480px) {
  .brand {
    gap: 8px;
  }

  .brand-mark {
    width: 30px;
    height: 30px;
    border-radius: 9px;
  }

  .brand-mark img {
    width: 100%;
    height: 100%;
  }

  .brand-name {
    display: none;
  }

  .topbar-right {
    gap: 5px;
  }

  .icon-btn {
    width: 30px;
    height: 30px;
    border-radius: 9px;
  }

  .icon-btn svg {
    width: 16px;
    height: 16px;
  }

  .user-box {
    height: 32px;
    min-width: 0;
    padding: 0 6px 0 4px;
  }

  .user-avatar {
    width: 22px;
    height: 22px;
    font-size: 11px;
  }

  .user-name {
    max-width: 56px;
    font-size: 12px;
  }

  .search-box {
    height: 52px;
    margin-top: 18px;
    padding: 0 6px 0 12px;
    border-radius: 15px;
  }

  .search-btn {
    width: 40px;
    height: 40px;
    border-radius: 12px;
  }

  .search-btn svg {
    width: 18px;
    height: 18px;
  }

  .filter-pill {
    padding: 6px 10px;
    font-size: 12px;
  }

  .site-card {
    min-height: 68px;
    padding: 11px;
  }

  .home-footer {
    padding-bottom: 18px;
  }
}

@media (max-width: 340px) {
  .brand {
    display: none;
  }

  .topbar {
    justify-content: flex-end;
  }

  .topbar-right {
    gap: 4px;
  }
}

@media (prefers-reduced-motion: reduce) {
  .site-card,
  .greeting-dot,
  .loader {
    animation: none;
  }

  * {
    scroll-behavior: auto !important;
  }
}

/* ========== 浅色模式（默认关闭，点顶栏开关即时切换） ========== */

.home.theme-light {
  color-scheme: light;
  color: #0f172a;
  background: #eef2f8;
}

.home.theme-light .bg-image {
  background-color: #e9eff7;
}

.home.theme-light:not(.has-bg) .bg-image {
  background:
    radial-gradient(1000px 620px at 50% -12%, rgba(var(--accent-rgb), 0.3), transparent 70%),
    radial-gradient(900px 600px at 105% 10%, rgba(129, 92, 246, 0.16), transparent 65%),
    linear-gradient(180deg, #f8fbff 0%, #eef3fa 62%, #e6edf7 100%);
}

.home.theme-light .bg-shade {
  background:
    linear-gradient(180deg, rgba(248, 250, 252, 0.58) 0%, rgba(248, 250, 252, 0.7) 48%, rgba(241, 246, 252, 0.94) 100%),
    radial-gradient(1100px 520px at 50% 0%, rgba(255, 255, 255, 0.25), rgba(241, 246, 252, 0.6));
}

.home.theme-light.bg-contain .bg-shade {
  background: linear-gradient(
    180deg,
    rgba(248, 250, 252, 0.6) 0%,
    rgba(248, 250, 252, 0.46) 46%,
    rgba(241, 246, 252, 0.86) 100%
  );
}

.home.theme-light .ambient {
  opacity: 0.16;
}

/* 顶栏 */
.home.theme-light .brand,
.home.theme-light .brand-name {
  color: #0f172a;
}

.home.theme-light .user-box {
  border-color: rgba(15, 23, 42, 0.12);
  background: rgba(255, 255, 255, 0.66);
}

.home.theme-light .user-avatar {
  color: #0369a1;
}

.home.theme-light .user-name {
  color: #0f172a;
}

.home.theme-light .icon-btn {
  border-color: rgba(15, 23, 42, 0.12);
  color: #334155;
  background: rgba(255, 255, 255, 0.72);
  box-shadow: 0 4px 14px -8px rgba(15, 23, 42, 0.3);
}

.home.theme-light .icon-btn:hover {
  color: #0f172a;
  border-color: rgba(var(--accent-rgb), 0.55);
  background: rgba(var(--accent-rgb), 0.14);
}

.home.theme-light .icon-btn.active {
  color: #04111f;
  border-color: transparent;
  background: var(--accent);
}

/* 英雄区 */
.home.theme-light .greeting {
  border-color: rgba(15, 23, 42, 0.1);
  color: #475569;
  background: rgba(255, 255, 255, 0.68);
}

.home.theme-light .site-title {
  color: #0f172a;
  text-shadow: 0 10px 30px rgba(255, 255, 255, 0.7);
}

.home.theme-light.bg-contain .site-title {
  text-shadow:
    0 1px 2px rgba(255, 255, 255, 0.9),
    0 6px 22px rgba(255, 255, 255, 0.75);
}

.home.theme-light .site-subtitle {
  color: #64748b;
  text-shadow: 0 1px 10px rgba(255, 255, 255, 0.85);
}

.home.theme-light.bg-contain .site-subtitle {
  color: #334155;
}

.home.theme-light .widget-grip {
  border-color: rgba(15, 23, 42, 0.14);
  color: #475569;
  background: rgba(255, 255, 255, 0.92);
}

/* 搜索框 */
.home.theme-light .search-box {
  border-color: rgba(15, 23, 42, 0.12);
  background: rgba(255, 255, 255, 0.78);
  box-shadow:
    0 22px 44px -26px rgba(15, 23, 42, 0.45),
    inset 0 1px 0 rgba(255, 255, 255, 0.9);
}

.home.theme-light .search-box:focus-within {
  background: rgba(255, 255, 255, 0.95);
  box-shadow:
    0 24px 50px -28px rgba(15, 23, 42, 0.5),
    0 0 0 4px rgba(var(--accent-rgb), 0.16);
}

.home.theme-light .engine-picker select {
  color: #1e293b;
}

.home.theme-light .engine-chevron {
  color: #64748b;
}

.home.theme-light .search-divider {
  background: rgba(15, 23, 42, 0.12);
}

.home.theme-light .search-input {
  color: #0f172a;
}

.home.theme-light .search-input::placeholder {
  color: #94a3b8;
}

.home.theme-light .key-hint {
  border-color: rgba(15, 23, 42, 0.12);
  color: #64748b;
  background: rgba(15, 23, 42, 0.04);
}

/* 管理条 */
.home.theme-light .manage-bar {
  border-color: rgba(var(--accent-rgb), 0.45);
  background: rgba(255, 255, 255, 0.6);
}

.home.theme-light .manage-btn {
  border-color: rgba(15, 23, 42, 0.14);
  color: #1e293b;
  background: rgba(255, 255, 255, 0.82);
}

.home.theme-light .manage-btn:hover {
  color: #0f172a;
  border-color: rgba(var(--accent-rgb), 0.55);
  background: rgba(var(--accent-rgb), 0.16);
}

.home.theme-light .manage-btn.primary {
  color: #04111f;
  border-color: transparent;
  background: var(--accent);
}

.home.theme-light .manage-tip {
  color: #64748b;
}

/* 分类筛选 */
.home.theme-light .filters {
  border-color: rgba(15, 23, 42, 0.1);
  background: rgba(255, 255, 255, 0.8);
  box-shadow: 0 12px 30px -20px rgba(15, 23, 42, 0.5);
}

.home.theme-light .filter-pill {
  color: #475569;
}

.home.theme-light .filter-pill:hover {
  color: #0f172a;
  background: rgba(15, 23, 42, 0.05);
}

.home.theme-light .filter-pill.active {
  color: #0f172a;
  border-color: rgba(var(--accent-rgb), 0.4);
  background: rgba(var(--accent-rgb), 0.18);
}

.home.theme-light .pill-count {
  color: #64748b;
  background: rgba(15, 23, 42, 0.06);
}

.home.theme-light .filter-pill.active .pill-count {
  color: #0f172a;
  background: rgba(var(--accent-rgb), 0.26);
}

/* 分类标题 */
.home.theme-light .group-head h2 {
  color: #0f172a;
}

.home.theme-light .group-count {
  color: #64748b;
}

.home.theme-light .group-line {
  background: linear-gradient(90deg, rgba(15, 23, 42, 0.14), rgba(15, 23, 42, 0));
}

/* 站点卡片 */
.home.theme-light .site-card {
  border-color: rgba(15, 23, 42, 0.08);
  background: rgba(255, 255, 255, 0.74);
  box-shadow:
    inset 0 1px 0 rgba(255, 255, 255, 0.8),
    0 10px 26px -20px rgba(15, 23, 42, 0.45);
}

.home.theme-light .site-card:hover {
  border-color: rgba(var(--accent-rgb), 0.5);
  background: rgba(255, 255, 255, 0.94);
  box-shadow:
    0 20px 40px -24px rgba(15, 23, 42, 0.5),
    0 0 0 1px rgba(var(--accent-rgb), 0.12);
}

.home.theme-light .site-icon {
  background: rgba(15, 23, 42, 0.06);
  box-shadow: inset 0 0 0 1px rgba(15, 23, 42, 0.08);
}

.home.theme-light .site-name {
  color: #0f172a;
}

.home.theme-light .site-desc {
  color: #64748b;
}

.home.theme-light .site-arrow {
  color: #94a3b8;
}

.home.theme-light .site-card:hover .site-arrow {
  color: var(--accent);
}

/* 卡片上的小按钮 */
.home.theme-light .tool-btn {
  border-color: rgba(15, 23, 42, 0.14);
  color: #334155;
  background: rgba(255, 255, 255, 0.94);
}

.home.theme-light .tool-btn:hover {
  color: #0f172a;
  background: rgba(var(--accent-rgb), 0.2);
}

.home.theme-light .proto-switch {
  border-color: rgba(15, 23, 42, 0.14);
  background: rgba(255, 255, 255, 0.94);
}

.home.theme-light .proto-btn {
  color: #475569;
}

.home.theme-light .proto-btn + .proto-btn {
  border-left-color: rgba(15, 23, 42, 0.1);
}

.home.theme-light .proto-btn:hover {
  color: #0f172a;
  background: rgba(var(--accent-rgb), 0.2);
}

/* 状态与页脚 */
.home.theme-light .loading-state,
.home.theme-light .error-state,
.home.theme-light .empty-state {
  color: #64748b;
}

.home.theme-light .loader {
  border-color: rgba(15, 23, 42, 0.12);
  border-top-color: var(--accent);
}

.home.theme-light .state-icon {
  border-color: rgba(15, 23, 42, 0.14);
  color: #475569;
  background: rgba(255, 255, 255, 0.72);
}

.home.theme-light .home-footer {
  border-top-color: rgba(15, 23, 42, 0.1);
  color: #64748b;
}

.home.theme-light .toast {
  border-color: rgba(15, 23, 42, 0.14);
  color: #0f172a;
  background: rgba(255, 255, 255, 0.97);
  box-shadow: 0 14px 34px -18px rgba(15, 23, 42, 0.45);
}

.home.theme-light .toast.error {
  border-color: rgba(220, 38, 38, 0.4);
  color: #b91c1c;
}

.home.theme-light .toast.success {
  border-color: rgba(22, 163, 74, 0.4);
  color: #15803d;
}

/* ========== 新功能相关样式（门禁 / 状态板 / 拖拽 / 引导 / 命令面板 / 内外网） ========== */

.key-btn {
  cursor: pointer;
  background: rgba(255, 255, 255, 0.06);
}

.key-btn:hover {
  color: #fff;
  border-color: rgba(var(--accent-rgb), 0.5);
}

/* 访问密码门禁 */
.gate {
  position: relative;
  z-index: 2;
  display: grid;
  place-items: center;
  min-height: 100vh;
  padding: 24px 16px;
}

.gate-card {
  display: flex;
  flex-direction: column;
  align-items: center;
  width: 100%;
  max-width: 360px;
  padding: 30px 26px 24px;
  border: 1px solid rgba(255, 255, 255, 0.12);
  border-radius: 20px;
  background: rgba(15, 23, 42, 0.62);
  backdrop-filter: blur(22px) saturate(1.1);
  box-shadow: 0 30px 70px -32px rgba(0, 0, 0, 0.9);
  text-align: center;
}

.gate-badge {
  display: grid;
  place-items: center;
  width: 52px;
  height: 52px;
  border-radius: 16px;
  color: #04111f;
  background: linear-gradient(135deg, #7dd3fc, var(--accent) 55%, #818cf8);
}

.gate-badge svg {
  width: 26px;
  height: 26px;
}

.gate-card h1 {
  margin-top: 16px;
  font-size: 22px;
  font-weight: 700;
  color: #fff;
}

.gate-desc {
  margin-top: 8px;
  color: rgba(226, 232, 240, 0.62);
  font-size: 12.5px;
  line-height: 1.6;
}

.gate-input {
  width: 100%;
  margin-top: 18px;
  padding: 11px 14px;
  border: 1px solid rgba(255, 255, 255, 0.16);
  border-radius: 11px;
  outline: none;
  color: #fff;
  background: rgba(255, 255, 255, 0.06);
  font-family: inherit;
  font-size: 14px;
}

.gate-input:focus {
  border-color: rgba(var(--accent-rgb), 0.6);
  box-shadow: 0 0 0 4px rgba(var(--accent-rgb), 0.12);
}

.gate-error {
  align-self: flex-start;
  margin-top: 8px;
  color: #fca5a5;
  font-size: 12px;
}

.gate-btn {
  width: 100%;
  margin-top: 14px;
  padding: 11px 0;
  border: 0;
  border-radius: 11px;
  color: #04111f;
  background: var(--accent);
  font-family: inherit;
  font-size: 14px;
  font-weight: 600;
  cursor: pointer;
  transition: filter 0.15s ease;
}

.gate-btn:hover {
  filter: brightness(1.08);
}

.gate-btn:disabled {
  opacity: 0.6;
  cursor: not-allowed;
}

.gate-link {
  margin-top: 14px;
  color: rgba(226, 232, 240, 0.45);
  font-size: 12px;
}

.gate-link:hover {
  color: var(--accent);
}

/* 分组拖动柄 */
.group-handle {
  display: grid;
  place-items: center;
  width: 22px;
  height: 22px;
  border: 1px solid rgba(var(--accent-rgb), 0.35);
  border-radius: 7px;
  color: var(--accent);
  background: rgba(var(--accent-rgb), 0.1);
  cursor: grab;
  touch-action: none;
}

.group-handle svg {
  width: 13px;
  height: 13px;
  pointer-events: none;
}

.group-handle:active {
  cursor: grabbing;
}

/* 卡片拖拽 / 分组拖拽的落位指示 */
.site-item.drag-source {
  opacity: 0.45;
}

.site-item.drop-before::after,
.site-item.drop-after::after {
  content: '';
  position: absolute;
  z-index: 3;
  left: 0;
  right: 0;
  height: 2px;
  border-radius: 2px;
  background: var(--accent);
  box-shadow: 0 0 10px rgba(var(--accent-rgb), 0.7);
  pointer-events: none;
}

.site-item.drop-before::after {
  top: -7px;
}

.site-item.drop-after::after {
  bottom: -7px;
}

.nav-group.drag-source {
  opacity: 0.45;
}

.nav-group.drop-before {
  box-shadow: inset 0 3px 0 0 var(--accent);
}

.nav-group.drop-after {
  box-shadow: inset 0 -3px 0 0 var(--accent);
}

.tool-btn.drag {
  cursor: grab;
  touch-action: none;
}

.tool-btn.drag:active {
  cursor: grabbing;
}

/* 管理模式：整张卡片都可以按住拖动排序（移动超过阈值才进入拖动，不影响普通点击） */
.home.managing .site-card {
  cursor: grab;
  touch-action: none;
}

.home.managing .site-card:active {
  cursor: grabbing;
}

body.navhub-sorting {
  cursor: grabbing;
  user-select: none;
}

/* 内网地址角标 */
.lan-tag {
  display: inline-block;
  margin-left: 5px;
  padding: 0 5px;
  border-radius: 5px;
  color: var(--accent);
  background: rgba(var(--accent-rgb), 0.16);
  font-size: 10px;
  font-style: normal;
  font-weight: 600;
  line-height: 15px;
  vertical-align: 1px;
}

/* 拖链接时的提示 */
.home.link-dragging .manage-bar {
  border-color: var(--accent);
  background: rgba(var(--accent-rgb), 0.16);
}

/* 首次使用引导 */
.guide-mask {
  position: fixed;
  z-index: 110;
  inset: 0;
  display: grid;
  place-items: center;
  padding: 16px;
  background: rgba(2, 6, 16, 0.66);
  backdrop-filter: blur(6px);
}

.guide-card {
  width: 100%;
  max-width: 470px;
  padding: 26px 26px 22px;
  border: 1px solid rgba(255, 255, 255, 0.14);
  border-radius: 18px;
  color: #e8eef8;
  background: rgba(13, 22, 40, 0.97);
  box-shadow: 0 30px 80px -30px rgba(0, 0, 0, 0.9);
}

.guide-card h3 {
  font-size: 19px;
  font-weight: 700;
}

.guide-sub {
  margin-top: 6px;
  color: rgba(148, 163, 184, 0.85);
  font-size: 12.5px;
}

.guide-steps {
  display: flex;
  flex-direction: column;
  gap: 12px;
  margin: 18px 0 20px;
  padding-left: 20px;
  list-style: decimal;
}

.guide-steps li {
  color: rgba(148, 163, 184, 0.85);
  font-size: 12.5px;
  line-height: 1.55;
}

.guide-steps b {
  display: block;
  margin-bottom: 2px;
  color: #f1f5f9;
  font-size: 13px;
  font-weight: 600;
}

.guide-steps span {
  display: block;
}

.guide-actions {
  display: flex;
  justify-content: flex-end;
  gap: 8px;
}

/* 浅色模式补充 */
.home.theme-light .gate-card {
  border-color: rgba(15, 23, 42, 0.1);
  background: rgba(255, 255, 255, 0.92);
  box-shadow: 0 30px 70px -34px rgba(15, 23, 42, 0.45);
}

.home.theme-light .gate-card h1 {
  color: #0f172a;
}

.home.theme-light .gate-desc {
  color: #64748b;
}

.home.theme-light .gate-input {
  border-color: rgba(15, 23, 42, 0.14);
  color: #0f172a;
  background: #fff;
}

.home.theme-light .gate-error {
  color: #b91c1c;
}

.home.theme-light .gate-link {
  color: #64748b;
}

.home.theme-light .key-btn:hover {
  color: #0f172a;
}

.home.theme-light .guide-card {
  border-color: rgba(15, 23, 42, 0.12);
  color: #0f172a;
  background: #fff;
  box-shadow: 0 30px 80px -34px rgba(15, 23, 42, 0.45);
}

.home.theme-light .guide-card h3 {
  color: #0f172a;
}

.home.theme-light .guide-sub,
.home.theme-light .guide-steps li {
  color: #475569;
}

.home.theme-light .guide-steps b {
  color: #0f172a;
  font-weight: 600;
}

.home.theme-light .btn.ghost {
  border-color: rgba(15, 23, 42, 0.14);
  color: #334155;
}

.home.theme-light .group-handle {
  color: var(--accent);
}

.home.theme-light .lan-tag {
  color: #0369a1;
  background: rgba(56, 189, 248, 0.18);
}
</style>
