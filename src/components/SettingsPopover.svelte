<script lang="ts">
  import { reader } from '../lib/state.svelte';
  import Icon from './Icon.svelte';

  interface Props {
    onResetView: () => void;
  }

  let { onResetView }: Props = $props();

  let windowWidth = $state(typeof window !== 'undefined' ? window.innerWidth : 1280);
  const isMobile = $derived(windowWidth <= 720);
  const zoomMin = $derived(isMobile ? 1 : 0.85);
  const zoomMax = 2.0;
  const fontMin = 0.8;
  const fontMax = 1.5;

  const isCustomZoom = $derived(Math.abs(reader.zoom - 1) > 0.02);
  const isCustomFont = $derived(Math.abs(reader.modalFontScale - 1) > 0.02);
  const zoomPct = $derived(
    Math.max(0, Math.min(100, ((reader.zoom - zoomMin) / (zoomMax - zoomMin)) * 100))
  );
  const fontPct = $derived(
    Math.max(0, Math.min(100, ((reader.modalFontScale - fontMin) / (fontMax - fontMin)) * 100))
  );

  function onWindowPointerDown(e: PointerEvent) {
    if (!reader.settingsOpen) return;
    const target = e.target as HTMLElement | null;
    if (target?.closest('[data-settings-root]')) return;
    reader.settingsOpen = false;
  }
</script>

<svelte:window onpointerdown={onWindowPointerDown} onresize={() => (windowWidth = window.innerWidth)} />

<!-- svelte-ignore a11y_click_events_have_key_events a11y_no_static_element_interactions -->
<div
  class="settings-scrim"
  class:open={reader.settingsOpen}
  onclick={() => (reader.settingsOpen = false)}
  aria-hidden={!reader.settingsOpen}
></div>

<div class="settings-clip" class:open={reader.settingsOpen} data-settings-root>
  <!-- Top-left concave 10px liquid fillet anchored to topbar, scales cleanly on GPU -->
  <svg class="dock-fillet fillet-tl" width="11" height="11" viewBox="0 0 11 11" aria-hidden="true">
    <path d="M 11 0 L 0 0 A 10 10 0 0 1 10 10 L 11 10 Z" fill="var(--surface)" />
  </svg>

  <aside
    class="settings-dock"
    class:open={reader.settingsOpen}
    role="dialog"
    aria-label="Настройки"
    aria-hidden={!reader.settingsOpen}
  >
    <!-- Bottom-right concave 10px liquid fillet riding smoothly down the right frame edge on GPU -->
    <svg class="dock-fillet fillet-br" width="11" height="11" viewBox="0 0 11 11" aria-hidden="true">
      <path d="M 11 0 L 0 0 A 10 10 0 0 1 10 10 L 11 10 Z" fill="var(--surface)" />
    </svg>

    <div class="settings-body">
  <div class="group">
    <div class="label">Тема</div>
    <div class="segmented three">
      <button
        type="button"
        class="seg-btn"
        class:active={reader.theme === 'auto'}
        tabindex={reader.settingsOpen ? 0 : -1}
        onclick={() => reader.setTheme('auto')}
      >
        <span>Авто</span>
      </button>
      <button
        type="button"
        class="seg-btn"
        class:active={reader.theme === 'light'}
        tabindex={reader.settingsOpen ? 0 : -1}
        onclick={() => reader.setTheme('light')}
      >
        <Icon name="sun" size={13} />
        <span>Свет</span>
      </button>
      <button
        type="button"
        class="seg-btn"
        class:active={reader.theme === 'dark'}
        tabindex={reader.settingsOpen ? 0 : -1}
        onclick={() => reader.setTheme('dark')}
      >
        <Icon name="moon" size={13} />
        <span>Тьма</span>
      </button>
    </div>
  </div>

  <div class="divider"></div>

  <div class="group">
    <div class="label-row">
      <span class="label">Масштаб · {Math.round(reader.zoom * 100)}%</span>
      {#if isCustomZoom}
        <button
          type="button"
          class="reset-link"
          tabindex={reader.settingsOpen ? 0 : -1}
          onclick={onResetView}
        >
          Сбросить
        </button>
      {:else}
        <span class="kbd-hint">Ctrl+± / пинч</span>
      {/if}
    </div>
    <input
      type="range"
      class="range-slider"
      min={zoomMin}
      max={zoomMax}
      step={0.05}
      value={Math.max(zoomMin, Math.min(zoomMax, reader.zoom))}
      style={`--pct: ${zoomPct.toFixed(1)}%`}
      tabindex={reader.settingsOpen ? 0 : -1}
      aria-label="Масштаб страницы"
      oninput={(e) => reader.setZoom(Number((e.currentTarget as HTMLInputElement).value))}
    />
  </div>

  <div class="divider"></div>

  <div class="group">
    <div class="label-row">
      <span class="label">Шрифт в модалке · {Math.round(reader.modalFontScale * 100)}%</span>
      {#if isCustomFont}
        <button
          type="button"
          class="reset-link"
          tabindex={reader.settingsOpen ? 0 : -1}
          onclick={() => reader.setModalFontScale(1)}
        >
          Сбросить
        </button>
      {/if}
    </div>
    <input
      type="range"
      class="range-slider"
      min={fontMin}
      max={fontMax}
      step={0.05}
      value={Math.max(fontMin, Math.min(fontMax, reader.modalFontScale))}
      style={`--pct: ${fontPct.toFixed(1)}%`}
      tabindex={reader.settingsOpen ? 0 : -1}
      aria-label="Размер шрифта в модалке"
      oninput={(e) => reader.setModalFontScale(Number((e.currentTarget as HTMLInputElement).value))}
    />
  </div>

  <div class="divider desktop-only"></div>

  <div class="group desktop-only">
    <button
      type="button"
      class="action-row"
      tabindex={reader.settingsOpen ? 0 : -1}
      onclick={() => {
        reader.settingsOpen = false;
        reader.toggleImmersive();
      }}
    >
      <span class="action-left">
        <Icon name="immersive" size={15} />
        <span>Режим без панелей</span>
      </span>
      <kbd>F</kbd>
    </button>
  </div>

  <div class="divider"></div>

  <div class="group">
    <div class="label">В панели аята</div>
    <button
      type="button"
      class="source-row"
      class:active={reader.showTranslation}
      tabindex={reader.settingsOpen ? 0 : -1}
      onclick={() => reader.toggleTranslation()}
    >
      <span>Перевод · Э. Кулиев</span>
      {#if reader.showTranslation}
        <Icon name="check" size={14} />
      {/if}
    </button>
    <button
      type="button"
      class="source-row"
      class:active={reader.showTafsir}
      tabindex={reader.settingsOpen ? 0 : -1}
      onclick={() => reader.toggleTafsir()}
    >
      <span>Тафсир · ас-Саади</span>
      {#if reader.showTafsir}
        <Icon name="check" size={14} />
      {/if}
    </button>
  </div>
  </div>
  </aside>
</div>

<style>
  .settings-scrim {
    position: fixed;
    top: var(--topbar-h);
    left: 0;
    right: 0;
    bottom: 0;
    z-index: 54;
    background: var(--scrim);
    opacity: 0;
    pointer-events: none;
    transition: opacity 210ms cubic-bezier(0.22, 1, 0.36, 1);
    will-change: opacity;
    backface-visibility: hidden;
  }

  .settings-scrim.open {
    opacity: 1;
    pointer-events: auto;
  }

  /* On desktop, subtle transparent click-catcher (no heavy dim needed over wide desktop stage) */
  @media (min-width: 721px) {
    .settings-scrim {
      background: transparent;
    }
  }

  .settings-clip {
    position: fixed;
    top: var(--topbar-h);
    right: 8px;
    padding-left: 11px;
    padding-bottom: 12px;
    z-index: 56;
    overflow: hidden;
    pointer-events: none;
  }

  .settings-dock {
    position: relative;
    width: 280px;
    background: var(--surface);
    border: none;
    border-radius: 0 0 0 12px;
    transform: translate3d(0, calc(-100% - 14px), 0);
    pointer-events: none;
    transition: transform 210ms var(--ease-out);
    will-change: transform;
    backface-visibility: hidden;
  }

  .settings-dock.open {
    transform: translate3d(0, 0, 0);
    pointer-events: auto;
  }

  .settings-body {
    padding: 12px 14px 14px 14px;
    display: flex;
    flex-direction: column;
    gap: 10px;
  }

  .dock-fillet {
    position: absolute;
    z-index: 2;
    display: block;
    overflow: visible;
    pointer-events: none;
  }

  /* Top-left concave 10px liquid fillet anchored to topbar, scales on GPU */
  .fillet-tl {
    top: 0;
    left: 1px;
    transform-origin: top right;
    transform: scale(0);
    opacity: 0;
    transition:
      transform 190ms var(--ease-out),
      opacity 110ms ease;
    will-change: transform, opacity;
  }

  .settings-clip.open .fillet-tl {
    transform: scale(1);
    opacity: 1;
  }

  /* Bottom-right concave 10px liquid fillet slides down with the dock on GPU */
  .fillet-br {
    bottom: -10px;
    right: 0;
  }

  .group {
    display: flex;
    flex-direction: column;
    gap: 6px;
  }

  .label-row {
    display: flex;
    align-items: center;
    justify-content: space-between;
  }

  .label {
    font-size: 11px;
    font-weight: 600;
    letter-spacing: 0.03em;
    color: var(--text-2);
  }

  .kbd-hint {
    font-size: 10.5px;
    color: var(--text-2);
    opacity: 0.8;
  }

  .reset-link {
    font-size: 11px;
    font-weight: 500;
    color: var(--accent);
    padding: 1px 6px;
    margin: -1px -6px;
    border-radius: 5px;
    transition: background-color 110ms var(--ease-out);
  }

  .reset-link:hover {
    background: var(--accent-bg);
  }

  .divider {
    height: 1px;
    background: var(--edge-subtle);
    margin: 0 -2px;
  }

  .segmented {
    display: grid;
    grid-template-columns: 1fr 1fr;
    gap: 4px;
    padding: 3px;
    border-radius: var(--r-control);
    background: var(--canvas);
  }

  .segmented.three {
    grid-template-columns: 1fr 1fr 1fr;
  }

  .seg-btn {
    display: inline-flex;
    align-items: center;
    justify-content: center;
    gap: 6px;
    height: 30px;
    border-radius: 6px;
    font-size: 12.5px;
    font-weight: 500;
    color: var(--text-2);
    transition: background-color 110ms var(--ease-out), color 110ms var(--ease-out);
  }

  .seg-btn:hover {
    color: var(--text);
  }

  .seg-btn.active {
    background: var(--surface);
    color: var(--text);
    box-shadow: 0 1px 2px rgba(0, 0, 0, 0.08);
  }

  .range-slider {
    -webkit-appearance: none;
    appearance: none;
    width: 100%;
    height: 22px;
    background: transparent;
    cursor: pointer;
    margin: 2px 0;
  }

  .range-slider::-webkit-slider-runnable-track {
    height: 6px;
    border-radius: 999px;
    background: linear-gradient(
      to right,
      var(--accent) 0%,
      var(--accent) var(--pct, 50%),
      var(--canvas) var(--pct, 50%),
      var(--canvas) 100%
    );
  }

  .range-slider::-webkit-slider-thumb {
    -webkit-appearance: none;
    appearance: none;
    width: 16px;
    height: 16px;
    margin-top: -5px;
    border-radius: 50%;
    background: var(--accent);
    border: 2px solid var(--surface);
    box-shadow: 0 1px 4px rgba(0, 0, 0, 0.22);
    transition: transform 110ms var(--ease-out);
  }

  .range-slider:active::-webkit-slider-thumb {
    transform: scale(1.14);
  }

  .range-slider::-moz-range-track {
    height: 6px;
    border-radius: 999px;
    background: var(--canvas);
  }

  .range-slider::-moz-range-progress {
    height: 6px;
    border-radius: 999px;
    background: var(--accent);
  }

  .range-slider::-moz-range-thumb {
    width: 14px;
    height: 14px;
    border-radius: 50%;
    background: var(--accent);
    border: 2px solid var(--surface);
    box-shadow: 0 1px 4px rgba(0, 0, 0, 0.22);
  }

  .action-row {
    width: 100%;
    height: 32px;
    padding: 0 8px;
    border-radius: 6px;
    display: flex;
    align-items: center;
    justify-content: space-between;
    font-size: 13px;
    color: var(--text);
    transition: background-color 110ms var(--ease-out);
  }

  .action-row:hover {
    background: var(--hover);
  }

  .action-left {
    display: inline-flex;
    align-items: center;
    gap: 8px;
  }

  .action-row kbd {
    font-family: var(--font-ui);
    font-size: 11px;
    color: var(--text-2);
    padding: 1px 6px;
    border-radius: 4px;
    border: 1px solid var(--edge);
  }

  .source-row {
    width: 100%;
    display: flex;
    align-items: center;
    justify-content: space-between;
    padding: 7px 8px;
    border-radius: 6px;
    font-size: 12.5px;
    color: var(--text-2);
    transition: background-color 110ms var(--ease-out), color 110ms var(--ease-out);
  }

  .source-row:hover {
    background: var(--hover);
    color: var(--text);
  }

  .source-row.active {
    background: var(--accent-bg);
    color: var(--accent);
    font-weight: 500;
  }

  @media (max-width: 720px) {
    .settings-scrim {
      top: 52px;
    }

    .settings-clip {
      top: 52px;
      right: 0;
    }

    .settings-dock {
      width: min(300px, calc(100vw - 24px));
    }

    .settings-body {
      max-height: calc(100dvh - 64px);
      overflow-y: auto;
      padding: 14px 14px 16px;
      gap: 11px;
    }

    .fillet-br {
      display: none;
    }

    .seg-btn {
      height: 38px;
      font-size: 13px;
    }

    .desktop-only {
      display: none;
    }

    .range-slider {
      height: 28px;
    }

    .range-slider::-webkit-slider-thumb {
      width: 20px;
      height: 20px;
      margin-top: -7px;
    }

    .kbd-hint {
      display: none;
    }

    .source-row {
      padding: 10px;
      font-size: 13.5px;
    }
  }
</style>
