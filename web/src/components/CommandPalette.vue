<template>
  <div class="palette-mask" @click.self="emit('close')">
    <div class="palette" :class="{ light: theme === 'light' }" role="dialog" aria-label="命令面板">
      <div class="palette-head">
        <svg viewBox="0 0 24 24" aria-hidden="true">
          <circle cx="10.8" cy="10.8" r="6.3" fill="none" stroke="currentColor" stroke-width="2" />
          <path d="M15.5 15.5L20 20" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" />
        </svg>
        <input
          ref="inputEl"
          v-model="query"
          class="palette-input"
          type="text"
          placeholder="搜索网站，或输入命令…"
          autocomplete="off"
          spellcheck="false"
          @keydown="onKeydown"
        />
        <kbd>Esc</kbd>
      </div>

      <ul v-if="items.length" class="palette-list">
        <li
          v-for="(item, index) in items"
          :key="item.key"
          class="palette-item"
          :class="{ active: index === cursor }"
          @mouseenter="cursor = index"
          @click="run(item)"
        >
          <span class="item-icon" :class="item.type">
            <svg v-if="item.type === 'command'" viewBox="0 0 24 24" aria-hidden="true">
              <path
                d="M5 7l5 5-5 5M12 17h7"
                fill="none"
                stroke="currentColor"
                stroke-width="1.8"
                stroke-linecap="round"
                stroke-linejoin="round"
              />
            </svg>
            <span v-else class="item-letter" :style="tint(item.site.name)">{{ initial(item.site.name) }}</span>
          </span>
          <span class="item-main">
            <span class="item-name">{{ item.label }}</span>
            <span class="item-hint">{{ item.hint }}</span>
          </span>
          <span v-if="item.type === 'site'" class="item-tag">{{ item.site.category_name || '网站' }}</span>
        </li>
      </ul>

      <p v-else class="palette-empty">没有匹配的网站或命令</p>

      <div class="palette-foot">
        <span><kbd>↑</kbd><kbd>↓</kbd> 选择</span>
        <span><kbd>Enter</kbd> 打开</span>
        <span><kbd>Esc</kbd> 关闭</span>
      </div>
    </div>
  </div>
</template>

<script setup>
import { ref, computed, onMounted, onUnmounted, nextTick } from 'vue';

const props = defineProps({
  sites: { type: Array, default: () => [] },
  commands: { type: Array, default: () => [] },
  theme: { type: String, default: 'dark' }
});

const emit = defineEmits(['close', 'select-site', 'run-command']);

const query = ref('');
const cursor = ref(0);
const inputEl = ref(null);

function initial(name) {
  return String(name || '?').trim().slice(0, 1).toUpperCase();
}

function hashName(name) {
  let hash = 0;
  const value = String(name || '');
  for (let i = 0; i < value.length; i += 1) hash = (hash * 31 + value.charCodeAt(i)) >>> 0;
  return hash;
}

function tint(name) {
  const hue = hashName(name) % 360;
  return { background: `linear-gradient(135deg, hsl(${hue} 68% 42%), hsl(${(hue + 45) % 360} 65% 30%))` };
}

const items = computed(() => {
  const q = query.value.trim().toLowerCase();
  const match = (text) => !q || String(text || '').toLowerCase().includes(q);

  const commands = props.commands
    .filter((cmd) => match(cmd.label) || match(cmd.hint))
    .map((cmd) => ({ key: `cmd:${cmd.key}`, type: 'command', label: cmd.label, hint: cmd.hint || '', command: cmd.key }));

  const sites = props.sites
    .filter((site) => match(site.name) || match(site.description) || match(site.url) || match(site.category_name))
    .slice(0, q ? 12 : 8)
    .map((site) => ({
      key: `site:${site.id}`,
      type: 'site',
      label: site.name,
      hint: site.description || hostOf(site.url),
      site
    }));

  // 有搜索词时网站优先；没搜索词时命令在前
  return q ? [...sites, ...commands] : [...commands, ...sites];
});

function hostOf(url) {
  try {
    return new URL(url).hostname;
  } catch {
    return '';
  }
}

function move(step) {
  const total = items.value.length;
  if (!total) return;
  cursor.value = (cursor.value + step + total) % total;
}

function run(item) {
  if (item.type === 'command') emit('run-command', item.command);
  else emit('select-site', item.site);
  emit('close');
}

function onKeydown(event) {
  if (event.key === 'ArrowDown') {
    event.preventDefault();
    move(1);
  } else if (event.key === 'ArrowUp') {
    event.preventDefault();
    move(-1);
  } else if (event.key === 'Enter') {
    event.preventDefault();
    const item = items.value[cursor.value];
    if (item) run(item);
  } else if (event.key === 'Escape') {
    event.preventDefault();
    emit('close');
  }
}

function onGlobalKey(event) {
  // 面板打开时按 Ctrl/⌘+K 再关掉
  if ((event.ctrlKey || event.metaKey) && String(event.key).toLowerCase() === 'k') {
    event.preventDefault();
    emit('close');
  }
}

onMounted(() => {
  nextTick(() => inputEl.value && inputEl.value.focus());
  window.addEventListener('keydown', onGlobalKey);
});

onUnmounted(() => window.removeEventListener('keydown', onGlobalKey));
</script>

<style scoped>
.palette-mask {
  position: fixed;
  z-index: 120;
  inset: 0;
  display: flex;
  justify-content: center;
  align-items: flex-start;
  padding: 12vh 16px 16px;
  background: rgba(2, 6, 16, 0.62);
  backdrop-filter: blur(5px);
}

.palette {
  width: 100%;
  max-width: 560px;
  overflow: hidden;
  border: 1px solid rgba(255, 255, 255, 0.14);
  border-radius: 16px;
  color: #e8eef8;
  background: rgba(13, 22, 40, 0.96);
  box-shadow: 0 30px 80px -30px rgba(0, 0, 0, 0.9);
  text-align: left;
}

.palette-head {
  display: flex;
  align-items: center;
  gap: 10px;
  padding: 12px 14px;
  border-bottom: 1px solid rgba(255, 255, 255, 0.08);
  color: rgba(226, 232, 240, 0.6);
}

.palette-head svg {
  width: 18px;
  height: 18px;
  flex-shrink: 0;
}

.palette-input {
  flex: 1;
  min-width: 0;
  border: 0;
  outline: 0;
  color: inherit;
  background: transparent;
  font-size: 15px;
  font-family: inherit;
}

.palette-input::placeholder {
  color: rgba(148, 163, 184, 0.7);
}

.palette-head kbd,
.palette-foot kbd {
  padding: 1px 6px;
  border: 1px solid rgba(255, 255, 255, 0.14);
  border-radius: 5px;
  color: rgba(226, 232, 240, 0.6);
  background: rgba(255, 255, 255, 0.05);
  font-size: 11px;
  font-family: inherit;
}

.palette-list {
  max-height: 55vh;
  overflow-y: auto;
  padding: 6px;
  list-style: none;
}

.palette-item {
  display: flex;
  align-items: center;
  gap: 10px;
  padding: 8px 10px;
  border-radius: 10px;
  cursor: pointer;
}

.palette-item.active {
  background: rgba(56, 189, 248, 0.16);
}

.item-icon {
  display: grid;
  place-items: center;
  flex-shrink: 0;
  width: 26px;
  height: 26px;
  border-radius: 8px;
  color: rgba(226, 232, 240, 0.7);
  background: rgba(255, 255, 255, 0.06);
}

.item-icon svg {
  width: 15px;
  height: 15px;
}

.item-letter {
  display: grid;
  place-items: center;
  width: 100%;
  height: 100%;
  border-radius: 8px;
  color: #fff;
  font-size: 12px;
  font-weight: 700;
}

.item-main {
  display: flex;
  flex-direction: column;
  gap: 1px;
  flex: 1;
  min-width: 0;
}

.item-name {
  overflow: hidden;
  font-size: 13.5px;
  font-weight: 600;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.item-hint {
  overflow: hidden;
  color: rgba(148, 163, 184, 0.8);
  font-size: 11.5px;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.item-tag {
  flex-shrink: 0;
  padding: 1px 7px;
  border-radius: 999px;
  color: rgba(148, 163, 184, 0.85);
  background: rgba(255, 255, 255, 0.06);
  font-size: 10.5px;
}

.palette-empty {
  padding: 26px 0;
  color: rgba(148, 163, 184, 0.8);
  font-size: 12.5px;
  text-align: center;
}

.palette-foot {
  display: flex;
  gap: 16px;
  padding: 9px 14px;
  border-top: 1px solid rgba(255, 255, 255, 0.08);
  color: rgba(148, 163, 184, 0.7);
  font-size: 11px;
}

/* 浅色 */
.palette.light {
  border-color: rgba(15, 23, 42, 0.12);
  color: #0f172a;
  background: rgba(255, 255, 255, 0.98);
}

.palette.light .palette-head,
.palette.light .palette-foot {
  border-color: rgba(15, 23, 42, 0.08);
  color: #64748b;
}

.palette.light .palette-item.active {
  background: rgba(56, 189, 248, 0.18);
}

.palette.light .item-hint,
.palette.light .item-tag {
  color: #64748b;
}

.palette.light .item-icon {
  color: #334155;
  background: rgba(15, 23, 42, 0.06);
}

.palette.light .palette-head kbd,
.palette.light .palette-foot kbd {
  border-color: rgba(15, 23, 42, 0.14);
  color: #475569;
  background: rgba(15, 23, 42, 0.04);
}
</style>
