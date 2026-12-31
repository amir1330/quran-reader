<script lang="ts">
  import { reader } from '../lib/state.svelte';
  import Icon from './Icon.svelte';

  interface Props {
    onResetView: () => void;
  }

  let { onResetView }: Props = $props();

  const zoomSteps = [0.85, 1, 1.15, 1.3, 1.5, 1.75];
  const modalFontSteps = [0.85, 1, 1.15, 1.35];
  const isCustomZoom = $derived(Math.abs(reader.zoom - 1) > 0.02);

  function onWindowPointerDown(e: PointerEvent) {
    if (!reader.settingsOpen) return;
    const target = e.target as HTMLElement | null;
    if (target?.closest('[data-settings-root]')) return;
    reader.settingsOpen = false;
  }
</script>

<svelte:window onpointerdown={onWindowPointerDown} />

<!-- Always-mounted GPU scrim (fades smoothly via opacity, zero mount blink!) -->
<!-- svelte-ignore a11y_click_events_have_key_events a11y_no_static_element_interactions -->
<div
  class="settings-scrim"
  class:open={reader.settingsOpen}
  onclick={() => (reader.settingsOpen = false)}
  aria-hidden={!reader.settingsOpen}
></div>

<!-- Always-mounted Fluid Liquid Corner Settings Dock merged seamlessly into topbar + right frame -->
<aside
  class="settings-dock"
  class:open={reader.settingsOpen}
  role="dialog"
  aria-label="Настройки"
  aria-hidden={!reader.settingsOpen}
  data-settings-root
>
  <!-- Top-left concave 10px liquid fillet connecting dock to topbar -->
  <svg class="dock-fillet fillet-tl" width="11" height="11" viewBox="0 0 11 11" aria-hidden="true">
    <path d="M 11 0 L 0 0 A 10 10 0 0 1 10 10 L 11 11 Z" fill="var(--surface)" />
    <path d="M 0 0.5 A 10 10 0 0 1 10.5 11" fill="none" stroke="var(--edge-subtle)" stroke-width="1" />
  </svg>

  <!-- Bottom-right concave 10px liquid fillet connecting dock to right frame edge -->
  <svg class="dock-fillet fillet-br" width="11" height="11" viewBox="0 0 11 11" aria-hidden="true">
    <path d="M 11 0 L 0 0 A 10 10 0 0 1 10 10 L 11 11 Z" fill="var(--surface)" />
    <path d="M 0 0.5 A 10 10 0 0 1 10.5 11" fill="none" stroke="var(--edge-subtle)" stroke-width="1" />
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
    <div class="zoom-grid">
      {#each zoomSteps as z (z)}
        <button
          type="button"
          class="zoom-chip"
          class:hide-mobile={z < 1}
          class:active={Math.abs(reader.zoom - z) < 0.04}
          tabindex={reader.settingsOpen ? 0 : -1}
          onclick={() => reader.setZoom(z)}
        >
          {Math.round(z * 100)}%
        </button>
      {/each}
    </div>
  </div>

  <div class="divider"></div>

  <div class="group">
    <div class="label-row">
      <span class="label">Шрифт в модалке</span>
      <span class="kbd-hint">{Math.round(reader.modalFontScale * 100)}%</span>
    </div>
    <div class="font-grid">
      {#each modalFontSteps as fs (fs)}
        <button
          type="button"
          class="zoom-chip"
          class:active={Math.abs(reader.modalFontScale - fs) < 0.04}
          tabindex={reader.settingsOpen ? 0 : -1}
          onclick={() => reader.setModalFontScale(fs)}
        >
          {Math.round(fs * 100)}%
        </button>
      {/each}
    </div>
  </div>

  <div class="divider"></div>

  <div class="group">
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

  /* Fluid Liquid Corner Dock merged into topbar & right frame — ZERO detached box! */
  .settings-dock {
    position: fixed;
    top: var(--topbar-h);
    right: 0;
    width: 280px;
    z-index: 56;
    background: var(--surface);
    border-left: 1px solid var(--edge-subtle);
    border-bottom: 1px solid var(--edge-subtle);
    border-radius: 0 0 0 12px;
    transform-origin: top right;
    transform: translate3d(0, -10px, 0) scale(0.95);
    opacity: 0;
    pointer-events: none;
    transition:
      transform 195ms var(--ease-out),
      opacity 170ms cubic-bezier(0.22, 1, 0.36, 1);
    will-change: transform, opacity;
    backface-visibility: hidden;
  }

  .settings-body {
    padding: 12px 16px 14px 14px;
    display: flex;
    flex-direction: column;
    gap: 10px;
  }

  .settings-dock.open {
    transform: translate3d(0, 0, 0) scale(1);
    opacity: 1;
    pointer-events: auto;
  }

  .dock-fillet {
    position: absolute;
    display: block;
    overflow: visible;
    pointer-events: none;
  }

  /* Seamless 10px concave liquid curve connecting left edge of dock to topbar */
  .fillet-tl {
    top: 0;
    left: -10px;
  }

  /* Seamless 10px concave liquid curve connecting bottom of dock to right edge of stage */
  .fillet-br {
    bottom: -10px;
    right: 8px;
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

  .zoom-grid {
    display: grid;
    grid-template-columns: repeat(3, 1fr);
    gap: 4px;
  }

  .font-grid {
    display: grid;
    grid-template-columns: repeat(4, 1fr);
    gap: 4px;
  }

  .zoom-chip {
    height: 28px;
    border-radius: 6px;
    font-size: 12px;
    font-weight: 500;
    background: var(--canvas);
    color: var(--text-2);
    transition: background-color 110ms var(--ease-out), color 110ms var(--ease-out);
  }

  .zoom-chip:hover {
    background: var(--hover);
    color: var(--text);
  }

  .zoom-chip.active {
    background: var(--accent-bg);
    color: var(--accent);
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

  /* Same fluid liquid corner dock on mobile — flush to topbar & right edge with concave fillet! */
  @media (max-width: 720px) {
    .settings-scrim {
      top: 52px;
    }

    .settings-dock {
      top: 52px;
      right: 0;
      width: min(300px, calc(100vw - 24px));
    }

    .settings-body {
      max-height: calc(100dvh - 64px);
      overflow-y: auto;
      padding: 14px 14px 16px;
      gap: 11px;
    }

    .fillet-br {
      right: 0;
    }

    .seg-btn {
      height: 38px;
      font-size: 13px;
    }

    .zoom-chip {
      height: 36px;
      font-size: 12.5px;
    }

    .zoom-chip.hide-mobile {
      display: none;
    }

    .zoom-grid {
      grid-template-columns: repeat(5, 1fr);
    }

    .action-row {
      height: 40px;
      font-size: 13.5px;
    }

    .action-row kbd,
    .kbd-hint {
      display: none;
    }

    .source-row {
      padding: 10px;
      font-size: 13.5px;
    }
  }
</style>
