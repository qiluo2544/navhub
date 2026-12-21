/**
 * 拖动排序（Pointer Events，鼠标 / 触屏通用，不依赖第三方库）。
 *
 * 约定：
 *   - 行元素带 data-sort-key="唯一 key"
 *   - 行内拖动按钮（或整张卡片）带 data-drag-handle
 *   - 在容器上绑定 @pointerdown="onPointerDown"
 *
 * canDrop(fromKey, toKey) 返回 false 的行不会出现插入指示线，也不能落位
 * （例如网站按分类排序时，只允许在同一分类内拖动）。
 *
 * threshold：指针移动超过该像素数才真正开始拖动；用于整卡可拖时区分「点击打开链接」与「拖动排序」。
 */
import { ref, onBeforeUnmount } from 'vue';

const EDGE_SCROLL = 72; // 拖到视口上下边缘多少像素内开始自动滚动
const EDGE_STEP = 14;

export function useDragSort({
  rowSelector = '[data-sort-key]',
  handleSelector = '[data-drag-handle]',
  keyAttr = 'sortKey', // 行元素上的 dataset 字段名，如 data-group-key → 'groupKey'
  canDrop = () => true,
  threshold = 4,
  axis = 'y', // 'y' | 'x' | 'auto'（auto 按容器 flex-direction 判断）
  onReorder
} = {}) {
  const draggingKey = ref('');
  const dropKey = ref('');
  const dropPos = ref(''); // 'before' | 'after'

  let pointerId = null;
  let pending = null; // { key, row, container, startX, startY }
  let dragging = false;
  let horizontal = false;
  let container = null;
  let activeKey = '';
  let lastTargetKey = '';
  let lastPos = '';

  function clearDrop() {
    dropKey.value = '';
    dropPos.value = '';
    lastTargetKey = '';
    lastPos = '';
  }

  function rowOf(node) {
    return node && node.closest ? node.closest(rowSelector) : null;
  }

  function preventNativeDrag(event) {
    if (pending) event.preventDefault();
  }

  function blockClick(event) {
    event.preventDefault();
    event.stopPropagation();
  }

  function suppressNextClick() {
    window.addEventListener('click', blockClick, true);
    window.setTimeout(() => window.removeEventListener('click', blockClick, true), 0);
  }

  function beginDrag() {
    if (!pending) return;
    dragging = true;
    activeKey = pending.key;
    container = pending.container;
    if (axis === 'x') horizontal = true;
    else if (axis === 'y') horizontal = false;
    else {
      const style = container ? window.getComputedStyle(container) : null;
      horizontal = !style || !String(style.flexDirection || '').startsWith('column');
    }
    draggingKey.value = activeKey;
    clearDrop();
    document.body.classList.add('navhub-sorting');
  }

  function onPointerDown(event) {
    if (event.button > 0 || pointerId !== null) return;
    const handle = event.target.closest ? event.target.closest(handleSelector) : null;
    if (!handle) return;
    const row = rowOf(handle);
    if (!row) return;
    const key = row.dataset[keyAttr];
    if (!key) return;

    const target = row.parentElement;
    if (!target) return;

    pointerId = event.pointerId;
    pending = {
      key,
      row,
      container: target,
      handle,
      startX: event.clientX,
      startY: event.clientY
    };
    dragging = false;
    container = null;
    activeKey = '';

    window.addEventListener('pointermove', onPointerMove, { passive: false });
    window.addEventListener('pointerup', onPointerUp);
    window.addEventListener('pointercancel', onPointerUp);
    window.addEventListener('dragstart', preventNativeDrag, true);

    // 手柄类元素直接拖动（无阈值）；整卡可拖时等超过阈值再开始，保留普通点击
    if (threshold <= 0) {
      event.preventDefault();
      beginDrag();
    }
  }

  function onPointerMove(event) {
    if (event.pointerId !== pointerId) return;

    if (!dragging && pending) {
      const dx = event.clientX - pending.startX;
      const dy = event.clientY - pending.startY;
      if (Math.hypot(dx, dy) < threshold) return;
      event.preventDefault();
      beginDrag();
    }
    if (!dragging) return;
    event.preventDefault();

    // 接近视口上下边缘时自动滚动，方便长列表跨屏拖动
    if (!horizontal) {
      if (event.clientY < EDGE_SCROLL) window.scrollBy(0, -EDGE_STEP);
      else if (event.clientY > window.innerHeight - EDGE_SCROLL) window.scrollBy(0, EDGE_STEP);
    }

    const row = rowOf(document.elementFromPoint(event.clientX, event.clientY));
    if (!row || !container.contains(row) || row.dataset[keyAttr] === activeKey) {
      clearDrop();
      return;
    }
    const key = row.dataset[keyAttr];
    if (!canDrop(activeKey, key)) {
      clearDrop();
      return;
    }
    const rect = row.getBoundingClientRect();
    const pos = horizontal
      ? event.clientX < rect.left + rect.width / 2 ? 'before' : 'after'
      : event.clientY < rect.top + rect.height / 2 ? 'before' : 'after';
    dropKey.value = key;
    dropPos.value = pos;
    lastTargetKey = key;
    lastPos = pos;
  }

  function stop() {
    window.removeEventListener('pointermove', onPointerMove);
    window.removeEventListener('pointerup', onPointerUp);
    window.removeEventListener('pointercancel', onPointerUp);
    window.removeEventListener('dragstart', preventNativeDrag, true);
    document.body.classList.remove('navhub-sorting');
  }

  async function onPointerUp(event) {
    if (event.pointerId !== pointerId) return;
    const wasDragging = dragging;
    const from = activeKey;
    const to = lastTargetKey;
    const pos = lastPos;

    stop();
    pointerId = null;
    pending = null;
    dragging = false;
    container = null;
    activeKey = '';
    draggingKey.value = '';
    clearDrop();

    if (wasDragging) {
      suppressNextClick();
      if (from && to && from !== to) await onReorder?.(from, to, pos);
    }
  }

  onBeforeUnmount(stop);

  return { draggingKey, dropKey, dropPos, onPointerDown };
}
