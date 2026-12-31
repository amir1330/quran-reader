import type { TransitionConfig } from 'svelte/transition';

/**
 * Smooth cubic ease-out for velvety scrim fades and mobile sheets (no sudden frame-2 jump/blink).
 */
export function smoothOut(t: number): number {
  return 1 - Math.pow(1 - t, 3);
}

/**
 * Snappy exponential ease-out for crisp desktop popovers.
 */
export function snappyOut(t: number): number {
  return 1 - Math.pow(1 - t, 4.2);
}

export interface PopoverParams {
  duration?: number;
  origin?: string;
  x?: number;
  y?: number;
  startScale?: number;
}

/**
 * Origin-aware directional popover / modal transition.
 */
export function directionalPop(
  _node: Element,
  {
    duration = 195,
    origin = 'center center',
    x = 0,
    y = -6,
    startScale = 0.96,
  }: PopoverParams = {}
): TransitionConfig {
  return {
    duration,
    easing: startScale === 1 ? smoothOut : snappyOut,
    css: (t, u) =>
      `transform-origin: ${origin}; opacity: ${t}; transform: translate3d(${(u * x).toFixed(2)}px, ${(u * y).toFixed(2)}px, 0) scale(${(startScale + (1 - startScale) * t).toFixed(4)});`,
  };
}

export function scrimFade(_node: Element, { duration = 210 } = {}): TransitionConfig {
  return {
    duration,
    easing: smoothOut,
    css: (t) => `opacity: ${t};`,
  };
}
