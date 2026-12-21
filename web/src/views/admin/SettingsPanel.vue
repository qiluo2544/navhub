<template>
  <div>
    <div class="page-head">
      <div>
        <h2 class="panel-title">系统设置</h2>
        <p class="panel-subtitle">自定义导航页外观、账号安全与数据备份</p>
      </div>
    </div>

    <div class="settings-layout">
      <div class="panel-card">
        <h3 class="card-title">基本设置</h3>

        <div class="field">
          <label>站点标题</label>
          <input v-model="form.title" class="input" type="text" maxlength="40" placeholder="显示在导航页顶部" />
        </div>

        <div class="field">
          <label>页脚文字</label>
          <input v-model="form.footer" class="input" type="text" maxlength="160" placeholder="显示在导航页底部" />
        </div>

        <div class="field">
          <label>主题色</label>
          <div class="accent-row">
            <button
              v-for="color in accentPresets"
              :key="color"
              class="accent-dot"
              :class="{ active: form.accent === color }"
              :style="{ background: color }"
              :title="color"
              :aria-label="`主题色 ${color}`"
              @click="form.accent = color"
            ></button>
            <label class="accent-custom" title="自定义颜色">
              <input v-model="form.accent" type="color" />
              <span>自定义</span>
            </label>
            <code class="accent-value">{{ form.accent }}</code>
          </div>
        </div>

        <div class="field">
          <label>背景图片</label>
          <div class="bg-row">
            <span class="bg-preview" :style="previewStyle">
              <span v-if="!form.background" class="bg-empty">
                <svg viewBox="0 0 24 24" aria-hidden="true">
                  <path
                    d="M4 5h16v14H4V5Zm2 2v8l3.2-3.2 2.8 2.8 3-3 3 3V7H6Z"
                    fill="currentColor"
                  />
                </svg>
              </span>
            </span>
            <div class="bg-actions">
              <div class="bg-buttons">
                <label class="btn ghost small upload-btn">
                  上传背景图
                  <input type="file" accept="image/png,image/jpeg,image/gif,image/webp,image/svg+xml" hidden @change="uploadBg" />
                </label>
                <button v-if="form.background" class="btn danger small" type="button" @click="form.background = ''">
                  清除背景
                </button>
              </div>
              <input v-model.trim="form.background" class="input" type="text" placeholder="或粘贴图片 URL" />
              <p class="field-hint">支持 JPG / PNG / WebP / GIF / SVG，单张不超过 3MB；建议使用 1920×1080 以上图片。</p>
            </div>
          </div>
        </div>

        <label class="checkbox-label">
          <input v-model="form.backgroundBlur" type="checkbox" />
          <span>背景模糊（毛玻璃效果）</span>
        </label>

        <label class="checkbox-label">
          <input v-model="form.ipv6Enabled" type="checkbox" @change="onIpv6Change" />
          <span>允许 IPv6 访问（默认关闭）</span>
        </label>
        <p class="field-hint ipv6-warning">
          安全提示：默认仅监听 IPv4（0.0.0.0），不监听公网 IPv6。开启后会监听所有 IPv6 地址（可能包含公网 IPv6），存在将 NavHub 直接暴露到公网的风险；请先确认防火墙或路由器已限制外部访问，确实需要 IPv6 时再开启。修改后需重启应用生效。
        </p>

        <p class="field-hint move-hint">
          天气组件与系统状态板的配置已移到左侧「小组件」。
        </p>

        <button class="btn save-btn" :disabled="saving" @click="saveBasic">
          {{ saving ? '保存中…' : '保存设置' }}
        </button>
      </div>

      <div class="side-col">
        <div class="panel-card">
          <h3 class="card-title">修改用户名</h3>

          <div class="field">
            <label>用户名</label>
            <input
              v-model.trim="usernameDraft"
              class="input"
              type="text"
              maxlength="32"
              placeholder="请输入新用户名"
              autocomplete="username"
            />
            <p class="field-hint">2–32 位中文、字母、数字、下划线、点或短横线；修改后即时生效，下次登录请使用新用户名。</p>
          </div>

          <button class="btn save-btn" :disabled="usernameSaving" @click="saveUsername">
            {{ usernameSaving ? '保存中…' : '修改用户名' }}
          </button>
        </div>

        <div class="panel-card">
          <h3 class="card-title">修改密码</h3>

          <div class="field">
            <label>原密码</label>
            <input v-model="pwd.oldPassword" class="input" type="password" autocomplete="current-password" />
          </div>
          <div class="field">
            <label>新密码（至少 6 位）</label>
            <input v-model="pwd.newPassword" class="input" type="password" autocomplete="new-password" />
          </div>
          <div class="field">
            <label>确认新密码</label>
            <input v-model="pwd.confirm" class="input" type="password" autocomplete="new-password" />
          </div>

          <button class="btn save-btn" :disabled="pwdSaving" @click="savePassword">
            {{ pwdSaving ? '修改中…' : '修改密码' }}
          </button>
        </div>

        <div class="panel-card">
          <h3 class="card-title">访问密码保护</h3>
          <p class="hint">
            开启后，访问导航首页需要先输入访问密码（管理后台仍用账号密码登录）。留空保存即关闭。
          </p>

          <div class="field">
            <label>访问密码（至少 4 位）</label>
            <input
              v-model="accessPwd"
              class="input"
              type="password"
              autocomplete="new-password"
              :placeholder="accessSet ? '已开启，填写新密码可修改' : '未开启'"
            />
          </div>

          <div class="data-actions">
            <button class="btn ghost small" :disabled="accessSaving || !accessPwd" @click="saveAccessPassword">
              {{ accessSaving ? '保存中…' : '保存访问密码' }}
            </button>
            <button v-if="accessSet" class="btn danger small" :disabled="accessSaving" @click="clearAccessPassword">
              关闭密码保护
            </button>
          </div>

          <p class="field-hint">密码只保存加盐哈希；开启后首页会先显示密码输入页。</p>
        </div>

        <div class="panel-card">
          <h3 class="card-title">数据管理</h3>
          <p class="hint">导出分类、网站、搜索引擎和设置；导入时会覆盖当前全部导航数据。</p>

          <div class="data-actions">
            <button class="btn ghost small" :disabled="exporting" @click="doExport">
              {{ exporting ? '导出中…' : '导出数据备份' }}
            </button>
            <label class="btn ghost small upload-btn">
              {{ importing ? '导入中…' : '导入数据备份' }}
              <input type="file" accept="application/json,.json" hidden :disabled="importing" @change="importBackup" />
            </label>
          </div>

          <p class="field-hint">建议在调整大量站点前先导出一份备份；数据库文件位于数据卷的 navhub.db。</p>
        </div>
      </div>
    </div>
  </div>
</template>

<script setup>
import { ref, computed, inject, watch, onMounted } from 'vue';
import { api, setToken } from '../../api.js';
import { useUser } from '../../composables/useUser.js';

const toast = inject('toast');
const markPasswordChanged = inject('markPasswordChanged', () => {});
const { username, setUsername } = useUser();
const usernameDraft = ref(username.value || '');
const usernameSaving = ref(false);

watch(username, (value) => {
  usernameDraft.value = value || '';
});

async function saveUsername() {
  const name = usernameDraft.value.trim();
  if (!name) {
    toast('用户名不能为空', 'error');
    return;
  }
  if (name === username.value) {
    toast('用户名未变化');
    return;
  }
  usernameSaving.value = true;
  try {
    const res = await api.updateUsername(name);
    if (res.token) setToken(res.token);
    setUsername(res.username || name);
    toast('用户名已更新，下次登录请使用新用户名');
  } catch (err) {
    toast(err.message || '修改用户名失败', 'error');
  } finally {
    usernameSaving.value = false;
  }
}

const form = ref({
  title: '',
  footer: '',
  background: '',
  backgroundBlur: false,
  accent: '#38bdf8',
  ipv6Enabled: false
});
const ipv6Initial = ref(false);
const saving = ref(false);
const pwd = ref({ oldPassword: '', newPassword: '', confirm: '' });
const pwdSaving = ref(false);
const exporting = ref(false);
const importing = ref(false);
const accessSet = ref(false);
const accessPwd = ref('');
const accessSaving = ref(false);

const accentPresets = ['#38bdf8', '#22c55e', '#f59e0b', '#f43f5e', '#8b5cf6', '#14b8a6'];

const previewStyle = computed(() => {
  const image = form.value.background;
  if (!image) return {};
  return { backgroundImage: `linear-gradient(180deg, rgba(5,10,22,.08), rgba(5,10,22,.25)), url(${JSON.stringify(image)})` };
});

async function load() {
  try {
    const data = await api.settings();
    form.value = {
      ...form.value,
      title: data.title || '',
      footer: data.footer || '',
      background: data.background || '',
      accent: data.accent || '#38bdf8',
      backgroundBlur: data.backgroundBlur === '1' || data.backgroundBlur === true,
      ipv6Enabled: data.ipv6Enabled === '1' || data.ipv6Enabled === true
    };
    ipv6Initial.value = form.value.ipv6Enabled;
    accessSet.value = !!data.accessPasswordSet;
  } catch (err) {
    toast(err.message, 'error');
  }
}

function onIpv6Change() {
  if (
    form.value.ipv6Enabled &&
    !confirm('开启 IPv6 访问后，NavHub 会监听所有 IPv6 地址（可能包含公网 IPv6），存在把服务直接暴露到公网的风险。\n\n请确认已在防火墙或路由器中限制外部访问。确定要开启吗？')
  ) {
    form.value.ipv6Enabled = false;
  }
}

async function saveBasic() {
  if (!/^#[0-9a-fA-F]{6}$/.test(form.value.accent)) {
    toast('主题色格式不正确', 'error');
    return;
  }
  const ipv6Changed = form.value.ipv6Enabled !== ipv6Initial.value;
  saving.value = true;
  try {
    await api.saveSettings({
      title: form.value.title,
      footer: form.value.footer,
      background: form.value.background,
      backgroundBlur: form.value.backgroundBlur,
      accent: form.value.accent,
      ipv6Enabled: form.value.ipv6Enabled
    });
    ipv6Initial.value = form.value.ipv6Enabled;
    toast(ipv6Changed ? '设置已保存，IPv6 监听变更需重启应用后生效' : '设置已保存');
  } catch (err) {
    toast(err.message, 'error');
  } finally {
    saving.value = false;
  }
}

async function saveAccessPassword() {
  if (accessPwd.value.length < 4) {
    toast('访问密码至少 4 位', 'error');
    return;
  }
  accessSaving.value = true;
  try {
    const res = await api.saveSettings({ accessPassword: accessPwd.value });
    accessSet.value = !!res.accessPasswordSet;
    accessPwd.value = '';
    toast('访问密码已保存，首页再次访问需要输入密码');
  } catch (err) {
    toast(err.message, 'error');
  } finally {
    accessSaving.value = false;
  }
}

async function clearAccessPassword() {
  if (!confirm('确定关闭访问密码保护吗？关闭后任何人可直接访问导航首页。')) return;
  accessSaving.value = true;
  try {
    const res = await api.saveSettings({ accessPassword: '' });
    accessSet.value = !!res.accessPasswordSet;
    toast('已关闭访问密码保护');
  } catch (err) {
    toast(err.message, 'error');
  } finally {
    accessSaving.value = false;
  }
}

async function uploadBg(event) {
  const file = event.target.files && event.target.files[0];
  if (!file) return;
  if (file.size > 3 * 1024 * 1024) {
    toast('图片不能超过 3MB', 'error');
    event.target.value = '';
    return;
  }
  try {
    const res = await api.upload(file);
    form.value.background = res.url;
    toast('上传成功，请记得点击「保存设置」');
  } catch (err) {
    toast(err.message, 'error');
  }
  event.target.value = '';
}

async function savePassword() {
  if (pwd.value.newPassword !== pwd.value.confirm) {
    toast('两次输入的新密码不一致', 'error');
    return;
  }
  if (pwd.value.newPassword.length < 6) {
    toast('新密码长度至少 6 位', 'error');
    return;
  }
  pwdSaving.value = true;
  try {
    await api.changePassword(pwd.value.oldPassword, pwd.value.newPassword);
    toast('密码修改成功');
    pwd.value = { oldPassword: '', newPassword: '', confirm: '' };
    markPasswordChanged();
  } catch (err) {
    toast(err.message, 'error');
  } finally {
    pwdSaving.value = false;
  }
}

async function doExport() {
  exporting.value = true;
  try {
    const res = await fetch(api.exportUrl(), {
      headers: { Authorization: `Bearer ${localStorage.getItem('navhub_token') || ''}` }
    });
    if (!res.ok) throw new Error('导出失败');
    const blob = await res.blob();
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `navhub-backup-${new Date().toISOString().slice(0, 10)}.json`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
    toast('备份已导出');
  } catch (err) {
    toast(err.message, 'error');
  } finally {
    exporting.value = false;
  }
}

async function importBackup(event) {
  const file = event.target.files && event.target.files[0];
  if (!file) return;
  if (file.size > 8 * 1024 * 1024) {
    toast('备份文件不能超过 8MB', 'error');
    event.target.value = '';
    return;
  }
  importing.value = true;
  try {
    const text = await file.text();
    const data = JSON.parse(text);
    if (!Array.isArray(data.categories) || !Array.isArray(data.sites) || !Array.isArray(data.search_engines)) {
      throw new Error('备份文件格式不正确');
    }
    const ok = confirm(
      `导入将覆盖当前 ${data.categories.length} 个分类、${data.sites.length} 个网站和 ${data.search_engines.length} 个搜索引擎，是否继续？`
    );
    if (!ok) return;
    const res = await api.importData(data);
    toast(`导入完成：${res.categories} 个分类、${res.sites} 个网站`);
    setTimeout(() => window.location.reload(), 700);
  } catch (err) {
    toast(err.message || '导入失败', 'error');
  } finally {
    importing.value = false;
    event.target.value = '';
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

.settings-layout {
  display: grid;
  grid-template-columns: minmax(0, 1.25fr) minmax(300px, 0.75fr);
  gap: 16px;
  align-items: start;
}

.side-col {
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

.card-title {
  margin-bottom: 16px;
  font-size: 15px;
  font-weight: 600;
}

.accent-row {
  display: flex;
  align-items: center;
  gap: 8px;
  flex-wrap: wrap;
}

.accent-dot {
  width: 24px;
  height: 24px;
  border: 2px solid transparent;
  border-radius: 50%;
  cursor: pointer;
  box-shadow: inset 0 0 0 1px rgba(255, 255, 255, 0.16);
  transition: transform 0.15s ease, border-color 0.15s ease;
}

.accent-dot:hover {
  transform: scale(1.1);
}

.accent-dot.active {
  border-color: #fff;
  box-shadow: 0 0 0 3px rgba(255, 255, 255, 0.13);
}

.accent-custom {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  padding: 5px 9px;
  border: 1px solid var(--border);
  border-radius: 7px;
  color: var(--text-dim);
  font-size: 11.5px;
  cursor: pointer;
}

.accent-custom:hover {
  border-color: var(--border-strong);
}

.accent-custom input {
  width: 18px;
  height: 18px;
  padding: 0;
  border: 0;
  border-radius: 4px;
  background: transparent;
  cursor: pointer;
}

.accent-value {
  color: var(--text-dim);
  font-family: 'Cascadia Code', Consolas, monospace;
  font-size: 11px;
}

.bg-row {
  display: flex;
  align-items: flex-start;
  gap: 12px;
}

.bg-preview {
  display: grid;
  place-items: center;
  flex-shrink: 0;
  width: 118px;
  height: 70px;
  overflow: hidden;
  border: 1px dashed var(--border-strong);
  border-radius: 9px;
  background-color: rgba(255, 255, 255, 0.03);
  background-size: cover;
  background-position: center;
}

.bg-empty {
  display: grid;
  place-items: center;
  width: 34px;
  height: 34px;
  border-radius: 8px;
  color: #52647e;
  background: rgba(255, 255, 255, 0.04);
}

.bg-empty svg {
  width: 22px;
  height: 22px;
}

.bg-actions {
  flex: 1;
  min-width: 0;
  display: flex;
  flex-direction: column;
  gap: 8px;
}

.bg-buttons {
  display: flex;
  gap: 6px;
  flex-wrap: wrap;
}

.ipv6-warning {
  color: #fbbf24;
  line-height: 1.6;
}

.field-hint {
  margin-top: 6px;
  color: #61728c;
  font-size: 11px;
  line-height: 1.5;
}

.checkbox-label {
  display: flex;
  align-items: center;
  gap: 8px;
  margin: 4px 0 18px;
  color: var(--text);
  font-size: 13px;
  cursor: pointer;
}

.checkbox-label input {
  width: 16px;
  height: 16px;
  accent-color: var(--primary);
}

.move-hint {
  margin: -6px 0 18px;
}

.save-btn {
  width: 100%;
  max-width: 220px;
}

.hint {
  margin-bottom: 14px;
  color: var(--text-dim);
  font-size: 12px;
  line-height: 1.6;
}

.data-actions {
  display: flex;
  gap: 8px;
  flex-wrap: wrap;
  margin-bottom: 10px;
}

.upload-btn {
  align-self: flex-start;
}

@media (max-width: 1050px) {
  .settings-layout {
    grid-template-columns: 1fr;
  }

  .side-col {
    display: grid;
    grid-template-columns: repeat(2, minmax(0, 1fr));
    align-items: start;
  }
}

@media (max-width: 680px) {
  .panel-card {
    padding: 14px;
  }

  .bg-row {
    flex-direction: column;
  }

  .bg-preview {
    width: 100%;
    height: 120px;
  }

  .side-col {
    grid-template-columns: 1fr;
  }

  .save-btn {
    max-width: none;
  }
}
</style>
