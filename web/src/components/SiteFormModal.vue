<template>
  <div class="modal-mask" @click.self="emit('close')">
    <div class="modal">
      <h3>{{ form.id ? '编辑网站' : '添加网站' }}</h3>

      <div class="field">
        <label>网站名称 *</label>
        <input v-model.trim="form.name" class="input" type="text" maxlength="40" placeholder="如：哔哩哔哩" />
      </div>

      <div class="field">
        <label>https 地址</label>
        <div class="url-row">
          <span class="url-scheme">https://</span>
          <input
            v-model.trim="form.url_https"
            class="input"
            type="text"
            placeholder="example.com"
            @blur="normalize('url_https')"
          />
        </div>
        <p class="field-hint">公网加密站点填这里；只填域名即可，保存时自动补全协议。</p>
      </div>

      <div class="field">
        <label>http 地址</label>
        <div class="url-row">
          <span class="url-scheme">http://</span>
          <input
            v-model.trim="form.url_http"
            class="input"
            type="text"
            placeholder="192.168.1.100:3000"
            @blur="normalize('url_http')"
          />
        </div>
        <p class="field-hint">内网或自建服务填这里；两份地址至少填一份，首页优先打开 https。</p>
      </div>

      <div class="field">
        <label>内网地址（可选）</label>
        <input
          v-model.trim="form.lan_url"
          class="input"
          type="text"
          placeholder="http://192.168.1.100:8080"
          @blur="normalizeLan"
        />
        <p class="field-hint">
          首页切到「内网」或自动判断为内网环境时优先打开这个地址；未写协议默认按 http:// 补全。
        </p>
      </div>

      <div class="field">
        <label>所属分类 *</label>
        <select v-model.number="form.category_id" class="select">
          <option v-for="cat in categories" :key="cat.id" :value="cat.id">{{ cat.name }}</option>
        </select>
      </div>

      <div class="field">
        <label>描述</label>
        <input
          v-model.trim="form.description"
          class="input"
          type="text"
          maxlength="120"
          placeholder="一句话介绍（可选）"
        />
      </div>

      <div class="field">
        <label>图标</label>
        <div class="icon-row">
          <span class="icon-preview" :style="tintStyle(form.name || '?')">
            <span>{{ initialOf(form.name || '?') }}</span>
            <img
              v-if="form.icon && !previewBroken"
              :src="form.icon"
              alt=""
              referrerpolicy="no-referrer"
              @error="previewBroken = true"
            />
          </span>
          <div class="icon-actions">
            <div class="icon-buttons">
              <label class="btn ghost small upload-btn">
                上传图片
                <input
                  type="file"
                  accept="image/png,image/jpeg,image/gif,image/webp,image/svg+xml,image/x-icon"
                  hidden
                  @change="uploadIcon"
                />
              </label>
              <button class="btn ghost small" type="button" @click="suggestIcon">自动获取图标</button>
              <button v-if="form.icon" class="btn ghost small" type="button" @click="clearIcon">清除</button>
            </div>
            <input
              v-model.trim="form.icon"
              class="input"
              type="text"
              placeholder="或粘贴图标 URL"
              @input="previewBroken = false"
            />
          </div>
        </div>
        <p class="field-hint">留空时首页会显示根据名称生成的首字母彩色图标。</p>
      </div>

      <p v-if="error" class="form-error">{{ error }}</p>

      <div class="modal-footer">
        <button class="btn ghost" @click="emit('close')">取消</button>
        <button class="btn" :disabled="saving" @click="save">{{ saving ? '保存中…' : '保存' }}</button>
      </div>
    </div>
  </div>
</template>

<script setup>
import { ref, watch } from 'vue';
import { api } from '../api.js';

const props = defineProps({
  categories: { type: Array, default: () => [] },
  // 传入站点为编辑模式；传 null 为新增
  site: { type: Object, default: null },
  defaultCategoryId: { type: Number, default: 0 },
  // 拖链接建卡 / 快捷添加时预填的地址
  prefillUrl: { type: String, default: '' }
});

const emit = defineEmits(['close', 'saved', 'error']);

const saving = ref(false);
const error = ref('');
const previewBroken = ref(false);
const form = ref({ id: 0, name: '', url_http: '', url_https: '', lan_url: '', category_id: 0, description: '', icon: '' });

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

function splitUrl(url) {
  const raw = String(url || '').trim();
  if (/^http:\/\//i.test(raw)) return { http: raw.replace(/^http:\/\//i, ''), https: '' };
  if (/^https:\/\//i.test(raw)) return { http: '', https: raw.replace(/^https:\/\//i, '') };
  return { http: '', https: raw };
}

function reset() {
  previewBroken.value = false;
  error.value = '';
  const site = props.site;
  if (site) {
    const legacy = splitUrl(site.url);
    form.value = {
      id: site.id,
      name: site.name || '',
      url_http: (site.url_http || legacy.http || '').replace(/^http:\/\//i, ''),
      url_https: (site.url_https || legacy.https || '').replace(/^https:\/\//i, ''),
      lan_url: site.lan_url || '',
      category_id: site.category_id || props.defaultCategoryId || (props.categories[0] && props.categories[0].id) || 0,
      description: site.description || '',
      icon: site.icon || ''
    };
  } else {
    // 拖链接建卡：把拖进来的地址拆进对应协议栏，标题先用域名
    const prefill = splitUrl(props.prefillUrl || '');
    let name = '';
    if (props.prefillUrl) {
      try {
        name = new URL(props.prefillUrl).hostname.replace(/^www\./, '');
      } catch {
        name = '';
      }
    }
    form.value = {
      id: 0,
      name: name.slice(0, 40),
      url_http: prefill.http,
      url_https: prefill.https,
      lan_url: '',
      category_id: props.defaultCategoryId || (props.categories[0] && props.categories[0].id) || 0,
      description: '',
      icon: ''
    };
  }
}

function normalizeLan() {
  form.value.lan_url = String(form.value.lan_url || '').trim();
}

watch(() => props.site, reset, { immediate: true });

function normalize(field) {
  let raw = String(form.value[field] || '').trim();
  if (!raw) return;
  // 允许直接粘贴完整地址，保存前统一还原成「只填域名部分」
  form.value[field] = raw.replace(/^https?:\/\//i, '').replace(/^\/\//, '');
}

function mainUrl() {
  const https = form.value.url_https.trim();
  const http = form.value.url_http.trim();
  if (https) return `https://${https.replace(/^https?:\/\//i, '')}`;
  if (http) return `http://${http.replace(/^https?:\/\//i, '')}`;
  return '';
}

function suggestIcon() {
  const url = mainUrl();
  if (!url) {
    error.value = '请先填写 http 或 https 地址';
    return;
  }
  try {
    form.value.icon = `${new URL(url).origin}/favicon.ico`;
    previewBroken.value = false;
    error.value = '';
  } catch {
    error.value = '网站地址格式不正确';
  }
}

function clearIcon() {
  form.value.icon = '';
  previewBroken.value = false;
}

async function uploadIcon(event) {
  const file = event.target.files && event.target.files[0];
  if (!file) return;
  if (file.size > 3 * 1024 * 1024) {
    error.value = '图片不能超过 3MB';
    event.target.value = '';
    return;
  }
  try {
    const res = await api.upload(file);
    form.value.icon = res.url;
    previewBroken.value = false;
    error.value = '';
  } catch (err) {
    error.value = err.message;
  }
  event.target.value = '';
}

async function save() {
  error.value = '';
  if (!form.value.name) {
    error.value = '请填写网站名称';
    return;
  }
  if (!form.value.url_http && !form.value.url_https) {
    error.value = 'http 地址与 https 地址至少填写一份';
    return;
  }
  if (!form.value.category_id) {
    error.value = '请先创建分类';
    return;
  }

  saving.value = true;
  try {
    const body = {
      name: form.value.name,
      url_http: form.value.url_http ? `http://${form.value.url_http.replace(/^https?:\/\//i, '')}` : '',
      url_https: form.value.url_https ? `https://${form.value.url_https.replace(/^https?:\/\//i, '')}` : '',
      lan_url: form.value.lan_url,
      category_id: form.value.category_id,
      description: form.value.description,
      icon: form.value.icon
    };
    if (form.value.id) await api.updateSite(form.value.id, body);
    else await api.createSite(body);
    emit('saved', form.value.id ? '网站已更新' : '网站已添加');
  } catch (err) {
    error.value = err.message;
    emit('error', err.message);
  } finally {
    saving.value = false;
  }
}
</script>

<style scoped>
.url-row {
  display: flex;
  align-items: stretch;
}

.url-scheme {
  display: inline-flex;
  align-items: center;
  padding: 0 10px;
  border: 1px solid var(--border);
  border-right: 0;
  border-radius: 9px 0 0 9px;
  color: var(--text-dim);
  background: rgba(255, 255, 255, 0.04);
  font-size: 12.5px;
  font-family: 'Cascadia Code', Consolas, monospace;
  white-space: nowrap;
}

.url-row .input {
  border-radius: 0 9px 9px 0;
}

.icon-row {
  display: flex;
  align-items: flex-start;
  gap: 12px;
}

.icon-preview {
  position: relative;
  display: grid;
  place-items: center;
  flex-shrink: 0;
  width: 48px;
  height: 48px;
  overflow: hidden;
  border: 1px solid var(--border);
  border-radius: 11px;
  color: #fff;
  background: var(--panel-2);
  font-size: 18px;
  font-weight: 700;
}

.icon-preview img {
  position: absolute;
  inset: 0;
  width: 100%;
  height: 100%;
  object-fit: cover;
  background: #fff;
}

.icon-actions {
  flex: 1;
  min-width: 0;
  display: flex;
  flex-direction: column;
  gap: 8px;
}

.icon-buttons {
  display: flex;
  gap: 6px;
  flex-wrap: wrap;
}

.upload-btn {
  align-self: flex-start;
}

.field-hint {
  margin-top: 6px;
  color: #61728c;
  font-size: 11px;
  line-height: 1.5;
}

.form-error {
  margin-top: 4px;
  color: var(--danger);
  font-size: 12.5px;
}
</style>
