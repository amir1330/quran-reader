/**
 * Hover-intent tooltip action for Svelte 5.
 * - Waits 520ms on cold hover so passing the mouse over toolbar icons never flickers.
 * - Uses a 350ms warm-up window so moving between adjacent icons feels instant (90ms).
 * - Immediately hides on pointerdown / click / Escape.
 */

export interface TooltipOptions {
  text: string;
  shortcut?: string;
  side?: 'top' | 'bottom' | 'left' | 'right';
  delay?: number;
}

const COLD_DELAY_MS = 520;
const WARM_DELAY_MS = 450;
const WARM_WINDOW_MS = 350;

let tooltipEl: HTMLDivElement | null = null;
let openTimer: ReturnType<typeof setTimeout> | null = null;
let activeNode: HTMLElement | null = null;
let lastHideAt = 0;

function ensureTooltipEl(): HTMLDivElement {
  if (!tooltipEl) {
    tooltipEl = document.createElement('div');
    tooltipEl.className = 'mushaf-tooltip';
    tooltipEl.setAttribute('role', 'tooltip');
    document.body.appendChild(tooltipEl);
  }
  return tooltipEl;
}

function positionTooltip(el: HTMLDivElement, anchor: HTMLElement, side: 'top' | 'bottom' | 'left' | 'right') {
  const rect = anchor.getBoundingClientRect();
  const tip = el.getBoundingClientRect();
  const gap = 8;
  const pad = 8;

  let top = 0;
  let left = 0;

  if (side === 'bottom') {
    top = rect.bottom + gap;
    left = rect.left + rect.width / 2 - tip.width / 2;
  } else if (side === 'top') {
    top = rect.top - tip.height - gap;
    left = rect.left + rect.width / 2 - tip.width / 2;
  } else if (side === 'right') {
    top = rect.top + rect.height / 2 - tip.height / 2;
    left = rect.right + gap;
  } else {
    top = rect.top + rect.height / 2 - tip.height / 2;
    left = rect.left - tip.width - gap;
  }

  left = Math.max(pad, Math.min(window.innerWidth - tip.width - pad, left));
  top = Math.max(pad, Math.min(window.innerHeight - tip.height - pad, top));

  el.style.left = `${Math.round(left)}px`;
  el.style.top = `${Math.round(top)}px`;
}

export function hideTooltip(recordWarm = true) {
  if (openTimer) {
    clearTimeout(openTimer);
    openTimer = null;
  }
  if (tooltipEl && tooltipEl.classList.contains('visible')) {
    tooltipEl.classList.remove('visible');
    if (recordWarm) lastHideAt = Date.now();
  }
  activeNode = null;
}

export function tooltip(node: HTMLElement, initial: TooltipOptions | string) {
  let opts: TooltipOptions = typeof initial === 'string' ? { text: initial } : initial;

  function showNow() {
    if (!opts.text) return;
    const el = ensureTooltipEl();
    el.innerHTML = '';
    const span = document.createElement('span');
    span.textContent = opts.text;
    el.appendChild(span);

    if (opts.shortcut) {
      const kbd = document.createElement('kbd');
      kbd.textContent = opts.shortcut;
      el.appendChild(kbd);
    }

    el.style.left = '-9999px';
    el.style.top = '-9999px';
    positionTooltip(el, node, opts.side ?? 'bottom');
    requestAnimationFrame(() => {
      if (activeNode === node) {
        el.classList.add('visible');
      }
    });
  }

  function onEnter(e: PointerEvent) {
    // Never show hover tooltips on touchscreens
    if (e.pointerType !== 'mouse') return;
    if (openTimer) clearTimeout(openTimer);
    activeNode = node;
    const isWarm =
      (tooltipEl && tooltipEl.classList.contains('visible')) ||
      Date.now() - lastHideAt < WARM_WINDOW_MS;
    const wait = isWarm ? WARM_DELAY_MS : (opts.delay ?? COLD_DELAY_MS);
    openTimer = setTimeout(() => {
      if (activeNode === node) showNow();
    }, wait);
  }

  function onLeave() {
    if (activeNode === node) {
      hideTooltip(true);
    }
  }

  function onDown() {
    if (activeNode === node) {
      hideTooltip(false);
    }
  }

  node.addEventListener('pointerenter', onEnter);
  node.addEventListener('pointerleave', onLeave);
  node.addEventListener('pointerdown', onDown);
  node.addEventListener('blur', onLeave);

  return {
    update(next: TooltipOptions | string) {
      opts = typeof next === 'string' ? { text: next } : next;
      if (activeNode === node && tooltipEl?.classList.contains('visible')) {
        showNow();
      }
    },
    destroy() {
      if (activeNode === node) hideTooltip(false);
      node.removeEventListener('pointerenter', onEnter);
      node.removeEventListener('pointerleave', onLeave);
      node.removeEventListener('pointerdown', onDown);
      node.removeEventListener('blur', onLeave);
    },
  };
}
