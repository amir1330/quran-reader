<script lang="ts">
  import { directionalPop, scrimFade } from '../lib/motion';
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

{#if reader.settingsOpen}
  <!-- svelte-ignore a11y_click_events_have_key_events a11y_no_static_element_interactions -->
  <div
    class="settings-scrim"
    onclick={() => (reader.settingsOpen = false)}
    transition:scrimFade={{ duration: 200 }}
  ></div>
  <div
    class="settings-popover"
    role="dialog"
    aria-label="Настройки"
    data-settings-root
    transition:directionalPop={{ duration: 165, origin: 'top right', x: 6, y: -8, startScale: 0.92 }}
  >
    <div class="group">
      <div class="label">Тема</div>
      <div class="segmented three">
        <button
          type="button"
          class="seg-btn"
          class:active={reader.theme === 'auto'}
          onclick={() => reader.setTheme('auto')}
        >
          <span>Авто</span>
        </button>
        <button
          type="button"
          class="seg-btn"
          class:active={reader.theme === 'light'}
          onclick={() => reader.setTheme('light')}
        >
          <Icon name="sun" size={13} />
          <span>Свет</span>
        </button>
        <button
          type="button"
          class="seg-btn"
          class:active={reader.theme === 'dark'}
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
          <button type="button" class="reset-link" onclick={onResetView}>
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
        onclick={() => reader.toggleTafsir()}
      >
        <span>Тафсир · ас-Саади</span>
        {#if reader.showTafsir}
          <Icon name="check" size={14} />
        {/if}
      </button>
    </div>
  </div>
{/if}

<style>
  .settings-popover {
    position: fixed;
    top: calc(var(--topbar-h) + 6px);
    right: 12px;
    width: 276px;
    z-index: 75;
    background: var(--surface-elevated);
    border: 1px solid var(--edge);
    border-radius: var(--r-panel);
    padding: 12px;
    box-shadow: 0 14px 36px rgba(0, 0, 0, 0.16), 0 2px 6px rgba(0, 0, 0, 0.08);
    display: flex;
    flex-direction: column;
    gap: 10px;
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
    background: var(--edge);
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

  .settings-scrim {
    display: none;
  }

  /* Mobile settings popover drops down directly from the top-right gear button (origin: top right!) */
  @media (max-width: 720px) {
    .settings-scrim {
      display: block;
      position: fixed;
      top: 52px;
      left: 0;
      right: 0;
      bottom: 0;
      z-index: 70;
      background: var(--scrim);
      backface-visibility: hidden;
    }

    .settings-popover {
      top: 56px;
      right: 8px;
      left: auto;
      bottom: auto;
      width: min(312px, calc(100vw - 16px));
      max-height: calc(100dvh - 72px);
      overflow-y: auto;
      border-radius: 14px;
      padding: 14px;
      gap: 11px;
      backface-visibility: hidden;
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
