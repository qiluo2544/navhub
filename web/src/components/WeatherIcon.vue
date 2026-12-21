<template>
  <svg
    class="weather-icon"
    :width="size"
    :height="size"
    viewBox="0 0 24 24"
    fill="none"
    stroke="currentColor"
    stroke-width="1.6"
    stroke-linecap="round"
    stroke-linejoin="round"
    aria-hidden="true"
    v-html="inner"
  ></svg>
</template>

<script setup>
import { computed } from 'vue';

// 线性图标，和站点其它图标风格一致；不依赖系统 emoji 字体（部分机器上会显示成方块）
const CLOUD = '<path d="M7 15h10.2a3.8 3.8 0 0 0 .4-7.58A5.5 5.5 0 0 0 7.1 6.1 4.4 4.4 0 0 0 7 15Z" />';

const ICONS = {
  sun:
    '<circle cx="12" cy="12" r="4.2" />' +
    '<path d="M12 2.6v2.2M12 19.2v2.2M2.6 12h2.2M19.2 12h2.2M5.5 5.5 7 7M17 17l1.5 1.5M5.5 18.5 7 17M17 7l1.5-1.5" />',
  partly:
    '<circle cx="8.2" cy="7.6" r="2.7" />' +
    '<path d="M8.2 2.6v1.3M3.9 5.2l.9.9M2.6 9.6h1.3M12.5 5.2l-.9.9" />' +
    '<path d="M8.5 19h9.2a3.4 3.4 0 0 0 .4-6.78A4.9 4.9 0 0 0 9.6 10.9 4 4 0 0 0 8.5 19Z" />',
  cloud: CLOUD,
  fog: CLOUD + '<path d="M5 18.2h14M7.5 21h9" />',
  rain: CLOUD + '<path d="M8.6 17.8 7.7 20.3M12.6 17.8l-.9 2.5M16.6 17.8l-.9 2.5" />',
  storm:
    '<path d="M7 14.5h10.2a3.8 3.8 0 0 0 .4-7.58A5.5 5.5 0 0 0 7.1 5.6 4.4 4.4 0 0 0 7 14.5Z" />' +
    '<path d="M12.8 12.2 10.2 16.8h3.1l-1.3 4" />',
  snow:
    '<path d="M7 14.5h10.2a3.8 3.8 0 0 0 .4-7.58A5.5 5.5 0 0 0 7.1 5.6 4.4 4.4 0 0 0 7 14.5Z" />' +
    '<path d="M8.5 18.2h.01M12 20.2h.01M15.5 18.2h.01M8.5 21h.01M15.5 21h.01" stroke-width="2.2" />',
  unknown:
    '<path d="M12 3.5a2 2 0 0 0-2 2v8.2a4 4 0 1 0 4 0V5.5a2 2 0 0 0-2-2Z" />' + '<path d="M12 9v6" />'
};

const props = defineProps({
  name: { type: String, default: 'unknown' },
  size: { type: [Number, String], default: 24 }
});

const inner = computed(() => ICONS[props.name] || ICONS.unknown);
</script>

<style scoped>
.weather-icon {
  flex-shrink: 0;
  display: block;
}
</style>
