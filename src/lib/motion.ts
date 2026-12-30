import type { TransitionConfig } from 'svelte/transition';

/**
 * Rich exponential quintic ease-out curve (fast launch, velvety deceleration tail).
 */
export function snappyOut(t: number): number {
  return 1 - Math.pow(1 - t, 4.5);
}

export interface PopoverParams {
  duration?: number;
  origin?: string;
  x?: number;
  y?: number;
  startScale?: number;
}

/**
 * Origin-aware directional popover / modal transition with rich quintic ease-out.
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
    easing: snappyOut,
    css: (t, u) =>
      `transform-origin: ${origin}; opacity: ${t}; transform: translate3d(${(u * x).toFixed(2)}px, ${(u * y).toFixed(2)}px, 0) scale(${(startScale + (1 - startScale) * t).toFixed(4)});`,
  };
}

export function scrimFade(_node: Element, { duration = 165 } = {}): TransitionConfig {
  return {
    duration,
    easing: snappyOut,
    css: (t) => `opacity: ${t};`,
  };
}
