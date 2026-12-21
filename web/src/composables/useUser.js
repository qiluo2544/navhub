import { ref } from 'vue';

const STORAGE_KEY = 'navhub_user';

function readStored() {
  try {
    return localStorage.getItem(STORAGE_KEY) || '';
  } catch {
    return '';
  }
}

// 全局共享当前管理员用户名：首页顶栏与后台侧边栏改任一处，另外一处同步更新
const username = ref(readStored());

export function useUser() {
  function setUsername(name) {
    const next = String(name || '').trim();
    username.value = next;
    try {
      if (next) localStorage.setItem(STORAGE_KEY, next);
      else localStorage.removeItem(STORAGE_KEY);
    } catch {
      /* localStorage 不可用时仅保留内存态 */
    }
  }

  return { username, setUsername };
}
