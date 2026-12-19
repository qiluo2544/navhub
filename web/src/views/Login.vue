<template>
  <div class="login-page">
    <div class="login-ambient login-ambient-a"></div>
    <div class="login-ambient login-ambient-b"></div>

    <div class="login-card">
      <router-link to="/" class="login-brand" aria-label="返回首页">
        <span class="login-mark">
          <svg viewBox="0 0 24 24" aria-hidden="true">
            <circle cx="12" cy="12" r="10.1" fill="none" stroke="currentColor" stroke-width="1.5" />
            <path d="M12 2.8L12.96 9.69L15.25 8.75L14.31 11.04L19 12L14.31 12.96L15.25 15.25L12.96 14.31L12 21.2L11.04 14.31L8.75 15.25L9.69 12.96L5 12L9.69 11.04L8.75 8.75L11.04 9.69Z" fill="currentColor" />
            <circle cx="12" cy="12" r="1.15" fill="#e0f2fe" />
          </svg>
        </span>
        <span>NavHub</span>
      </router-link>

      <div class="login-heading">
        <h1>欢迎回来</h1>
        <p>登录后管理站点、分类与导航页外观</p>
      </div>

      <form class="login-form" @submit.prevent="submit">
        <div class="field">
          <label for="username">用户名</label>
          <input
            id="username"
            v-model="username"
            class="input"
            type="text"
            autocomplete="username"
            placeholder="请输入用户名"
            required
            autofocus
          />
        </div>

        <div class="field">
          <label for="password">密码</label>
          <div class="password-wrap">
            <input
              id="password"
              v-model="password"
              class="input"
              :type="showPassword ? 'text' : 'password'"
              autocomplete="current-password"
              placeholder="请输入密码"
              required
            />
            <button
              class="password-toggle"
              type="button"
              :aria-label="showPassword ? '隐藏密码' : '显示密码'"
              @click="showPassword = !showPassword"
            >
              <svg v-if="showPassword" viewBox="0 0 24 24" aria-hidden="true">
                <path
                  d="M3 3l18 18M10.6 10.6a2 2 0 0 0 2.8 2.8M9.9 5.3A10.8 10.8 0 0 1 12 5c5.4 0 9 5.2 9 7 0 .8-.7 2.1-2 3.4M6.2 6.8C3.8 8.3 3 10.3 3 12c0 1.8 3.6 7 9 7 1.3 0 2.5-.3 3.6-.8"
                  fill="none"
                  stroke="currentColor"
                  stroke-width="1.7"
                  stroke-linecap="round"
                />
              </svg>
              <svg v-else viewBox="0 0 24 24" aria-hidden="true">
                <path
                  d="M3 12c0-1.8 3.6-7 9-7s9 5.2 9 7-3.6 7-9 7-9-5.2-9-7Z"
                  fill="none"
                  stroke="currentColor"
                  stroke-width="1.7"
                />
                <circle cx="12" cy="12" r="2.6" fill="none" stroke="currentColor" stroke-width="1.7" />
              </svg>
            </button>
          </div>
        </div>

        <p v-if="error" class="login-error" role="alert">{{ error }}</p>

        <button class="btn login-btn" type="submit" :disabled="loading">
          {{ loading ? '登录中…' : '登 录' }}
        </button>
      </form>

      <div class="login-foot">
        <router-link to="/">← 返回导航页</router-link>
        <span>首次部署请查看 README 获取初始账号</span>
      </div>
    </div>
  </div>
</template>

<script setup>
import { ref } from 'vue';
import { useRouter, useRoute } from 'vue-router';
import { api, setToken } from '../api.js';

const router = useRouter();
const route = useRoute();
const username = ref('');
const password = ref('');
const error = ref('');
const loading = ref(false);
const showPassword = ref(false);

async function submit() {
  error.value = '';
  loading.value = true;
  try {
    const res = await api.login(username.value, password.value);
    setToken(res.token);
    localStorage.setItem('navhub_user', res.username || username.value);
    localStorage.setItem('navhub_default_pw', res.usingDefaultPassword ? '1' : '0');
    const redirect = typeof route.query.redirect === 'string' ? route.query.redirect : '/admin';
    router.push(redirect.startsWith('/') ? redirect : '/admin');
  } catch (err) {
    error.value = err.message;
  } finally {
    loading.value = false;
  }
}
</script>

<style scoped>
.login-page {
  position: relative;
  display: flex;
  align-items: center;
  justify-content: center;
  min-height: 100vh;
  overflow: hidden;
  padding: 24px 16px;
  background:
    radial-gradient(900px 560px at 50% -12%, rgba(24, 72, 116, 0.5), transparent 65%),
    linear-gradient(180deg, #071120 0%, #050914 58%, #04070f 100%);
}

.login-ambient {
  position: fixed;
  border-radius: 50%;
  filter: blur(100px);
  opacity: 0.28;
  pointer-events: none;
}

.login-ambient-a {
  top: -140px;
  left: 18%;
  width: 400px;
  height: 400px;
  background: rgba(56, 189, 248, 0.65);
}

.login-ambient-b {
  right: 8%;
  bottom: -120px;
  width: 360px;
  height: 360px;
  background: rgba(129, 92, 246, 0.45);
}

.login-card {
  position: relative;
  z-index: 1;
  width: 100%;
  max-width: 410px;
  padding: 34px 32px 26px;
  border: 1px solid rgba(255, 255, 255, 0.12);
  border-radius: 22px;
  background: rgba(12, 20, 36, 0.78);
  box-shadow:
    0 40px 100px -40px rgba(0, 0, 0, 0.95),
    inset 0 1px 0 rgba(255, 255, 255, 0.06);
  backdrop-filter: blur(26px) saturate(1.1);
}

.login-brand {
  display: inline-flex;
  align-items: center;
  gap: 10px;
  color: rgba(248, 250, 252, 0.94);
  font-size: 14px;
  font-weight: 700;
  letter-spacing: 0.15em;
}

.login-mark {
  display: grid;
  place-items: center;
  width: 32px;
  height: 32px;
  border-radius: 9px;
  color: #04111f;
  background: linear-gradient(135deg, #7dd3fc, #38bdf8 55%, #818cf8);
  box-shadow: 0 6px 20px -6px rgba(56, 189, 248, 0.8);
}

.login-mark svg {
  width: 20px;
  height: 20px;
}

.login-heading {
  margin: 30px 0 26px;
}

.login-heading h1 {
  font-size: 27px;
  font-weight: 700;
  letter-spacing: 0.01em;
}

.login-heading p {
  margin-top: 9px;
  color: var(--text-dim);
  font-size: 13px;
}

.login-form .field label {
  font-size: 12.5px;
  color: rgba(226, 232, 240, 0.58);
}

.login-form .input {
  height: 44px;
  border-color: rgba(255, 255, 255, 0.1);
  background: rgba(15, 25, 44, 0.85);
}

.password-wrap {
  position: relative;
}

.password-wrap .input {
  padding-right: 44px;
}

.password-toggle {
  position: absolute;
  top: 50%;
  right: 6px;
  display: grid;
  place-items: center;
  width: 32px;
  height: 32px;
  border: 0;
  border-radius: 7px;
  color: rgba(226, 232, 240, 0.42);
  background: transparent;
  cursor: pointer;
  transform: translateY(-50%);
}

.password-toggle:hover {
  color: rgba(248, 250, 252, 0.9);
}

.password-toggle svg {
  width: 18px;
  height: 18px;
}

.login-error {
  margin: -2px 0 13px;
  padding: 9px 12px;
  border: 1px solid rgba(248, 113, 113, 0.28);
  border-radius: 8px;
  color: #fca5a5;
  background: rgba(248, 113, 113, 0.08);
  font-size: 12.5px;
}

.login-btn {
  width: 100%;
  height: 44px;
  margin-top: 4px;
  border-radius: 10px;
  font-size: 14px;
  letter-spacing: 0.08em;
}

.login-foot {
  display: flex;
  justify-content: space-between;
  gap: 12px;
  margin-top: 24px;
  padding-top: 18px;
  border-top: 1px solid rgba(255, 255, 255, 0.08);
  color: rgba(226, 232, 240, 0.38);
  font-size: 11.5px;
}

.login-foot a {
  color: rgba(226, 232, 240, 0.58);
}

.login-foot a:hover {
  color: var(--primary);
}

@media (max-width: 460px) {
  .login-card {
    padding: 28px 22px 22px;
    border-radius: 18px;
  }

  .login-heading h1 {
    font-size: 24px;
  }

  .login-foot {
    flex-direction: column;
    gap: 7px;
  }
}
</style>
