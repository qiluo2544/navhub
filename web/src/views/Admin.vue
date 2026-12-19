<template>
  <div class="admin-layout">
    <aside class="sidebar">
      <div class="sidebar-head">
        <router-link to="/" class="logo" aria-label="返回导航页">
          <span class="logo-mark">
            <svg viewBox="0 0 24 24" aria-hidden="true">
              <circle cx="12" cy="12" r="10.1" fill="none" stroke="currentColor" stroke-width="1.5" />
              <path d="M12 2.8L12.96 9.69L15.25 8.75L14.31 11.04L19 12L14.31 12.96L15.25 15.25L12.96 14.31L12 21.2L11.04 14.31L8.75 15.25L9.69 12.96L5 12L9.69 11.04L8.75 8.75L11.04 9.69Z" fill="currentColor" />
              <circle cx="12" cy="12" r="1.15" fill="#e0f2fe" />
            </svg>
          </span>
          <span class="logo-text">
            <strong>NavHub</strong>
            <small>管理后台</small>
          </span>
        </router-link>
      </div>

      <nav class="menu" aria-label="后台导航">
        <button
          v-for="item in menu"
          :key="item.key"
          class="menu-item"
          :class="{ active: tab === item.key }"
          @click="tab = item.key"
        >
          <span class="menu-icon">
            <svg viewBox="0 0 24 24" aria-hidden="true">
              <path :d="item.path" fill="currentColor" />
            </svg>
          </span>
          <span>{{ item.label }}</span>
        </button>
      </nav>

      <div class="sidebar-footer">
        <button
          class="side-user"
          type="button"
          title="账号设置（修改用户名等）"
          aria-label="账号设置"
          @click="tab = 'settings'"
        >
          <span class="side-avatar" aria-hidden="true">{{ userInitial }}</span>
          <span class="side-user-info">
            <span class="side-user-label">当前管理员</span>
            <span class="side-user-name" :title="username || '管理员'">{{ username || '管理员' }}</span>
          </span>
          <span class="side-user-edit" aria-hidden="true">
            <svg viewBox="0 0 20 20" aria-hidden="true">
              <path
                d="M4 16h3l8.5-8.5a1.8 1.8 0 0 0-2.5-2.5L4.5 13.5 4 16Z"
                fill="none"
                stroke="currentColor"
                stroke-width="1.6"
                stroke-linejoin="round"
              />
            </svg>
          </span>
        </button>
        <router-link to="/" class="side-link" title="返回导航页" aria-label="返回导航页">
          <svg viewBox="0 0 24 24" aria-hidden="true">
            <path
              d="M10 5H5v14h5M14 8l4 4-4 4M18 12H9"
              fill="none"
              stroke="currentColor"
              stroke-width="1.7"
              stroke-linecap="round"
              stroke-linejoin="round"
            />
          </svg>
          返回导航页
        </router-link>
        <button class="side-link logout" title="退出登录" aria-label="退出登录" @click="logout">
          <svg viewBox="0 0 24 24" aria-hidden="true">
            <path
              d="M14 5h5v14h-5M10 8l-4 4 4 4M6 12h9"
              fill="none"
              stroke="currentColor"
              stroke-width="1.7"
              stroke-linecap="round"
              stroke-linejoin="round"
            />
          </svg>
          退出登录
        </button>
      </div>
    </aside>

    <main class="content">
      <div class="content-inner">
        <div v-if="showDefaultWarning" class="security-banner" role="status">
          <span class="banner-icon">!</span>
          <p>
            当前仍在使用默认密码 <code>admin123</code>，为了安全请立即前往
            <button class="banner-link" @click="tab = 'settings'">系统设置</button>
            修改。
          </p>
          <button class="banner-close" aria-label="关闭提示" @click="dismissWarning">×</button>
        </div>

        <Dashboard v-if="tab === 'dashboard'" />
        <SiteManager v-else-if="tab === 'sites'" />
        <CategoryManager v-else-if="tab === 'categories'" />
        <EngineManager v-else-if="tab === 'engines'" />
        <WidgetsPanel v-else-if="tab === 'widgets'" />
        <SettingsPanel v-else-if="tab === 'settings'" />
      </div>
    </main>

    <transition name="fade">
      <div v-if="toast" class="toast" :class="toastType">{{ toast }}</div>
    </transition>
  </div>
</template>

<script setup>
import { ref, computed, provide, onMounted } from 'vue';
import { useRouter } from 'vue-router';
import { api, setToken } from '../api.js';
import { useUser } from '../composables/useUser.js';
import Dashboard from './admin/Dashboard.vue';
import SiteManager from './admin/SiteManager.vue';
import CategoryManager from './admin/CategoryManager.vue';
import EngineManager from './admin/EngineManager.vue';
import WidgetsPanel from './admin/WidgetsPanel.vue';
import SettingsPanel from './admin/SettingsPanel.vue';

const router = useRouter();
const tab = ref('dashboard');
const toast = ref('');
const toastType = ref('success');
const showDefaultWarning = ref(localStorage.getItem('navhub_default_pw') === '1');
let toastTimer = null;

const { username, setUsername } = useUser();
const userInitial = computed(() => {
  const name = String(username.value || '管理员').trim();
  return name ? Array.from(name)[0].toUpperCase() : '管';
});

onMounted(async () => {
  try {
    const me = await api.me({ silent: true });
    if (me && me.username) setUsername(me.username);
  } catch {
    /* 未登录或会话失效时保持现状 */
  }
});

const menu = [
  {
    key: 'dashboard',
    label: '仪表盘',
    path: 'M3 3h8v9H3V3Zm10 0h8v5h-8V3ZM3 14h8v7H3v-7Zm10-2h8v9h-8v-9Z'
  },
  {
    key: 'sites',
    label: '网站管理',
    path: 'M12 2a10 10 0 1 0 0 20 10 10 0 0 0 0-20Zm6.93 9h-3.02a15.5 15.5 0 0 0-1.1-5.02A8.02 8.02 0 0 1 18.93 11ZM12 4.04c.83 1.2 1.48 2.53 1.84 3.96h-3.68A13.9 13.9 0 0 1 12 4.04ZM4.07 13h3.02c.17 1.77.55 3.47 1.1 5.02A8.02 8.02 0 0 1 4.07 13Zm3.02-2H4.07a8.02 8.02 0 0 1 4.12-5.02A15.5 15.5 0 0 0 7.09 11ZM12 19.96a13.9 13.9 0 0 1-1.84-3.96h3.68A13.9 13.9 0 0 1 12 19.96ZM14.19 14h-4.38a13.5 13.5 0 0 1 0-4h4.38a13.5 13.5 0 0 1 0 4Zm.72 4.02c.55-1.55.93-3.25 1.1-5.02h3.02a8.02 8.02 0 0 1-4.12 5.02Z'
  },
  {
    key: 'categories',
    label: '分类管理',
    path: 'M3 3h7v7H3V3Zm11 0h7v7h-7V3ZM3 14h7v7H3v-7Zm11 0h7v7h-7v-7Z'
  },
  {
    key: 'engines',
    label: '搜索引擎',
    path: 'M9.5 3a6.5 6.5 0 0 1 5.2 10.4l5 5-1.4 1.4-5-5A6.5 6.5 0 1 1 9.5 3Zm0 2a4.5 4.5 0 1 0 0 9 4.5 4.5 0 0 0 0-9Z'
  },
  {
    key: 'widgets',
    label: '小组件',
    path: 'M3 3h8v8H3V3Zm10 0h8v5h-8V3ZM3 13h8v8H3v-8Zm10-3h8v11h-8V10Z'
  },
  {
    key: 'settings',
    label: '系统设置',
    path: 'M19.14 12.94a7.07 7.07 0 0 0 .05-.94 7.07 7.07 0 0 0-.05-.94l2.03-1.58a.5.5 0 0 0 .12-.64l-1.92-3.32a.5.5 0 0 0-.61-.22l-2.39.96a7.03 7.03 0 0 0-1.62-.94l-.36-2.54A.5.5 0 0 0 13.9 2h-3.8a.5.5 0 0 0-.49.42l-.36 2.54c-.59.24-1.13.56-1.62.94l-2.39-.96a.5.5 0 0 0-.61.22L2.71 8.48a.5.5 0 0 0 .12.64l2.03 1.58c-.03.31-.05.63-.05.94s.02.63.05.94l-2.03 1.58a.5.5 0 0 0-.12.64l1.92 3.32c.14.24.42.34.61.22l2.39-.96c.49.38 1.03.7 1.62.94l.36 2.54c.04.24.25.42.49.42h3.8c.24 0 .45-.18.49-.42l.36-2.54c.59-.24 1.13-.56 1.62-.94l2.39.96c.19.12.47.02.61-.22l1.92-3.32a.5.5 0 0 0-.12-.64l-2.03-1.58ZM12 15.5A3.5 3.5 0 1 1 12 8.5a3.5 3.5 0 0 1 0 7Z'
  }
];

function showToast(message, type = 'success') {
  toast.value = message;
  toastType.value = type;
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => (toast.value = ''), 2600);
}

provide('toast', showToast);
provide('markPasswordChanged', () => {
  localStorage.setItem('navhub_default_pw', '0');
  showDefaultWarning.value = false;
});

function dismissWarning() {
  showDefaultWarning.value = false;
}

function logout() {
  setToken('');
  localStorage.removeItem('navhub_user');
  localStorage.removeItem('navhub_default_pw');
  router.push('/login');
}
</script>

<style scoped>
.admin-layout {
  min-height: 100vh;
  background:
    radial-gradient(900px 500px at 80% -10%, rgba(29, 78, 122, 0.16), transparent 65%),
    var(--bg);
}

.sidebar {
  position: fixed;
  z-index: 50;
  inset: 0 auto 0 0;
  display: flex;
  flex-direction: column;
  width: 232px;
  padding: 22px 14px 18px;
  border-right: 1px solid var(--border);
  background:
    linear-gradient(180deg, rgba(15, 26, 47, 0.94), rgba(7, 12, 23, 0.97)),
    var(--panel);
  backdrop-filter: blur(18px);
}

.sidebar-head {
  padding: 0 6px;
}

.logo {
  display: inline-flex;
  align-items: center;
  gap: 10px;
  color: var(--text);
}

.logo-mark {
  display: grid;
  place-items: center;
  width: 35px;
  height: 35px;
  border-radius: 10px;
  color: #04111f;
  background: linear-gradient(135deg, #7dd3fc, #38bdf8 55%, #818cf8);
  box-shadow: 0 6px 20px -7px rgba(56, 189, 248, 0.85);
}

.logo-mark svg {
  width: 21px;
  height: 21px;
}

.logo-text {
  display: flex;
  flex-direction: column;
  gap: 1px;
  line-height: 1.15;
}

.logo-text strong {
  font-size: 14px;
  font-weight: 700;
  letter-spacing: 0.12em;
}

.logo-text small {
  color: var(--text-dim);
  font-size: 10.5px;
  letter-spacing: 0.08em;
}

.menu {
  display: flex;
  flex: 1;
  flex-direction: column;
  gap: 3px;
  margin-top: 30px;
}

.menu-item {
  position: relative;
  display: flex;
  align-items: center;
  gap: 11px;
  width: 100%;
  padding: 10px 12px;
  border: 1px solid transparent;
  border-radius: 9px;
  color: rgba(226, 232, 240, 0.55);
  background: transparent;
  font-family: inherit;
  font-size: 13.5px;
  text-align: left;
  cursor: pointer;
  transition: all 0.16s ease;
}

.menu-item:hover {
  color: var(--text);
  background: rgba(255, 255, 255, 0.04);
}

.menu-item.active {
  color: #e0f2fe;
  border-color: rgba(var(--primary-rgb), 0.16);
  background: linear-gradient(90deg, rgba(var(--primary-rgb), 0.16), rgba(var(--primary-rgb), 0.05));
}

.menu-item.active::before {
  content: '';
  position: absolute;
  top: 9px;
  bottom: 9px;
  left: -1px;
  width: 3px;
  border-radius: 3px;
  background: var(--primary);
  box-shadow: 0 0 12px rgba(var(--primary-rgb), 0.65);
}

.menu-icon {
  display: grid;
  place-items: center;
  width: 18px;
  height: 18px;
  flex-shrink: 0;
  opacity: 0.82;
}

.menu-icon svg {
  width: 17px;
  height: 17px;
}

.sidebar-footer {
  display: flex;
  flex-direction: column;
  gap: 4px;
  padding-top: 14px;
  border-top: 1px solid var(--border);
}

.side-user {
  display: flex;
  align-items: center;
  gap: 9px;
  width: 100%;
  margin-bottom: 6px;
  padding: 6px 6px 10px;
  border: 0;
  border-bottom: 1px solid var(--border);
  border-radius: 8px 8px 0 0;
  color: inherit;
  background: transparent;
  font-family: inherit;
  text-align: left;
  cursor: pointer;
  transition: background 0.15s ease;
}

.side-user:hover {
  background: rgba(var(--primary-rgb), 0.06);
}

.side-avatar {
  display: grid;
  place-items: center;
  width: 30px;
  height: 30px;
  flex-shrink: 0;
  border-radius: 9px;
  color: var(--primary);
  background: rgba(var(--primary-rgb), 0.16);
  font-size: 13px;
  font-weight: 600;
}

.side-user-info {
  display: flex;
  flex: 1;
  flex-direction: column;
  gap: 1px;
  min-width: 0;
}

.side-user-label {
  color: var(--text-dim);
  font-size: 10.5px;
}

.side-user-name {
  overflow: hidden;
  color: var(--text);
  font-size: 13px;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.side-user-edit {
  display: grid;
  place-items: center;
  width: 24px;
  height: 24px;
  flex-shrink: 0;
  color: var(--text-dim);
}

.side-user-edit svg {
  width: 14px;
  height: 14px;
}

.side-user:hover .side-user-edit {
  color: var(--primary);
}

.side-link {
  display: flex;
  align-items: center;
  gap: 9px;
  padding: 8px 10px;
  border: 0;
  border-radius: 8px;
  color: var(--text-dim);
  background: none;
  font-family: inherit;
  font-size: 12.5px;
  text-align: left;
  cursor: pointer;
  transition: all 0.16s ease;
}

.side-link svg {
  width: 17px;
  height: 17px;
  flex-shrink: 0;
}

.side-link:hover {
  color: var(--primary);
  background: rgba(var(--primary-rgb), 0.06);
}

.side-link.logout:hover {
  color: var(--danger);
  background: rgba(248, 113, 113, 0.07);
}

.content {
  width: calc(100% - 232px);
  margin-left: 232px;
  padding: 30px clamp(18px, 3vw, 38px) 46px;
}

.content-inner {
  width: 100%;
  max-width: 1180px;
  margin: 0 auto;
}

.security-banner {
  display: flex;
  align-items: center;
  gap: 11px;
  margin-bottom: 18px;
  padding: 11px 14px;
  border: 1px solid rgba(250, 204, 21, 0.25);
  border-radius: 10px;
  color: #fde68a;
  background: rgba(250, 204, 21, 0.07);
  font-size: 12.5px;
}

.banner-icon {
  display: grid;
  place-items: center;
  flex-shrink: 0;
  width: 20px;
  height: 20px;
  border: 1px solid rgba(250, 204, 21, 0.45);
  border-radius: 50%;
  font-size: 12px;
  font-weight: 700;
}

.security-banner p {
  flex: 1;
}

.security-banner code {
  padding: 1px 4px;
  border-radius: 4px;
  background: rgba(0, 0, 0, 0.28);
  font-family: inherit;
  font-size: 12px;
}

.banner-link {
  padding: 0;
  border: 0;
  color: #facc15;
  background: none;
  font-family: inherit;
  font-size: inherit;
  text-decoration: underline;
  cursor: pointer;
}

.banner-close {
  flex-shrink: 0;
  width: 24px;
  height: 24px;
  border: 0;
  border-radius: 6px;
  color: rgba(253, 230, 138, 0.55);
  background: transparent;
  font-size: 18px;
  line-height: 1;
  cursor: pointer;
}

.banner-close:hover {
  color: #fde68a;
  background: rgba(250, 204, 21, 0.1);
}

.fade-enter-active,
.fade-leave-active {
  transition: opacity 0.2s ease;
}

.fade-enter-from,
.fade-leave-to {
  opacity: 0;
}

@media (max-width: 860px) {
  .sidebar {
    position: sticky;
    inset: 0;
    width: 100%;
    padding: 11px 14px 0;
    flex-direction: row;
    flex-wrap: wrap;
    align-items: center;
    gap: 10px;
    border-right: 0;
    border-bottom: 1px solid var(--border);
  }

  .sidebar-head {
    padding: 0;
  }

  .logo-text small {
    display: none;
  }

  .menu {
    order: 3;
    flex: 0 0 100%;
    width: 100%;
    flex-direction: row;
    gap: 2px;
    margin-top: 0;
    padding-bottom: 8px;
    overflow-x: auto;
    scrollbar-width: none;
  }

  .menu::-webkit-scrollbar {
    display: none;
  }

  .menu-item {
    width: auto;
    flex-shrink: 0;
    padding: 8px 10px;
    white-space: nowrap;
  }

  .menu-item.active::before {
    display: none;
  }

  .sidebar-footer {
    flex-direction: row;
    gap: 2px;
    margin-left: auto;
    padding-top: 0;
    border-top: 0;
  }

  .side-link {
    padding: 7px 8px;
  }

  .side-link svg {
    width: 16px;
    height: 16px;
  }

  .content {
    width: 100%;
    margin-left: 0;
    padding: 20px 14px 38px;
  }
}

@media (max-width: 520px) {
  .logo-text strong {
    font-size: 13px;
  }

  .side-link {
    font-size: 0;
    gap: 0;
  }

  .side-link svg {
    width: 18px;
    height: 18px;
  }

  .menu-item {
    gap: 7px;
    font-size: 12.5px;
  }
}
</style>
