<script lang="ts">
  import { onMount } from 'svelte';
  import { audioPlayer } from '../lib/audio.svelte';
  import { offlineAudio } from '../lib/audio-cache.svelte';
  import { RECITER_LIST, RECITERS, type ReciterId } from '../lib/audio-url';
  import { isPhoneDevice, reader } from '../lib/state.svelte';
  import type { MetaData } from '../lib/types';
  import AnimatedNumber from './AnimatedNumber.svelte';
  import Icon from './Icon.svelte';

  interface Props {
    meta: MetaData | null;
    onResetView: () => void;
  }

  let { meta, onResetView }: Props = $props();
  let confirmClear = $state(false);
  let confirmClearTimer: ReturnType<typeof setTimeout> | null = null;
  let bodyEl = $state<HTMLDivElement | null>(null);
  let dockHeight = $state(360);

  const activeReciterInfo = $derived(RECITERS[reader.reciter]);

  onMount(() => {
    const t = setTimeout(() => {
      if (!offlineAudio.initialized && !offlineAudio.downloading) {
        void offlineAudio.refreshStats(reader.reciter);
      }
    }, 800);
    return () => clearTimeout(t);
  });

  $effect(() => {
    const el = bodyEl;
    if (!el) return;
    const measure = () => {
      const h = Math.ceil(el.offsetHeight);
      if (h > 0) dockHeight = h;
    };
    measure();
    if (typeof ResizeObserver !== 'undefined') {
      const ro = new ResizeObserver(measure);
      ro.observe(el);
      return () => ro.disconnect();
    }
  });

  $effect(() => {
    const rec = reader.reciter;
    if (reader.settingsOpen && (!offlineAudio.initialized || offlineAudio.reciter !== rec)) {
      if (!offlineAudio.downloading) {
        void offlineAudio.refreshStats(rec);
      }
    }
    if (!reader.settingsOpen && confirmClear) {
      confirmClear = false;
      if (confirmClearTimer) {
        clearTimeout(confirmClearTimer);
        confirmClearTimer = null;
      }
    }
  });

  function selectReciter(id: ReciterId) {
    if (reader.reciter === id) return;
    if (offlineAudio.downloading) offlineAudio.pause();
    confirmClear = false;
    reader.setReciter(id);
    audioPlayer.onReciterChanged();
    void offlineAudio.refreshStats(id);
  }

  function onClearClick() {
    if (!confirmClear) {
      confirmClear = true;
      if (confirmClearTimer) clearTimeout(confirmClearTimer);
      confirmClearTimer = setTimeout(() => {
        confirmClear = false;
        confirmClearTimer = null;
      }, 4000);
      return;
    }
    confirmClear = false;
    if (confirmClearTimer) {
      clearTimeout(confirmClearTimer);
      confirmClearTimer = null;
    }
    void offlineAudio.clear(reader.reciter);
  }

  const isPhone = isPhoneDevice();
  const zoomMin = 1;
  const zoomMax = 2.0;
  const fontMin = 0.8;
  const fontMax = 1.5;

  const themeIdx = $derived(reader.theme === 'auto' ? 0 : reader.theme === 'light' ? 1 : 2);
  const reciterIdx = $derived(reader.reciter === 'ayyoub' ? 0 : 1);
  const isCustomZoom = $derived(Math.abs(reader.zoom - 1) > 0.02);
  const isCustomFont = $derived(Math.abs(reader.modalFontScale - 1) > 0.02);
  const zoomPct = $derived(
    Math.max(0, Math.min(100, ((reader.zoom - zoomMin) / (zoomMax - zoomMin)) * 100))
  );
  const fontPct = $derived(
    Math.max(0, Math.min(100, ((reader.modalFontScale - fontMin) / (fontMax - fontMin)) * 100))
  );
</script>

<!-- svelte-ignore a11y_click_events_have_key_events a11y_no_static_element_interactions -->
<div
  class="settings-scrim"
  class:open={reader.settingsOpen}
  onclick={(e) => {
    e.stopPropagation();
    e.preventDefault();
    reader.settingsOpen = false;
  }}
  aria-hidden={!reader.settingsOpen}
></div>

<aside
  class="settings-shell"
  class:open={reader.settingsOpen}
  style={`--dock-h: ${dockHeight}px`}
  role="dialog"
  aria-label="Настройки"
  aria-hidden={!reader.settingsOpen}
  data-settings-root
>
  <!-- Concave fillets physically anchored to the morphing corner shell (zero desync!) -->
  <svg class="dock-fillet fillet-tl" width="11" height="11" viewBox="0 0 11 11" aria-hidden="true">
    <path d="M 11 0 L 0 0 A 10 10 0 0 1 10 10 L 11 10 Z" fill="var(--surface)" />
  </svg>
  <svg class="dock-fillet fillet-br" width="11" height="11" viewBox="0 0 11 11" aria-hidden="true">
    <path d="M 11 0 L 0 0 A 10 10 0 0 1 10 10 L 11 10 Z" fill="var(--surface)" />
  </svg>

  <div class="settings-mask">
    <div bind:this={bodyEl} class="settings-body">
  <div class="group">
    <div class="label">Тема</div>
    <div class="segmented three">
      <span
        class="seg-thumb three"
        style={`transform: translate3d(${themeIdx * 100}%, 0, 0)`}
        aria-hidden="true"
      ></span>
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

  {#if !isPhone}
    <div class="divider"></div>

    <div class="group">
      <div class="label-row">
        <span class="label">Масштаб · <AnimatedNumber value={Math.round(reader.zoom * 100)} />%</span>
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
  {/if}

  <div class="divider"></div>

  <div class="group">
    <div class="label-row">
      <span class="label">Шрифт в модалке · <AnimatedNumber value={Math.round(reader.modalFontScale * 100)} />%</span>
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
      <span class="check-pop" class:shown={reader.showTranslation} aria-hidden="true">
        <Icon name="check" size={14} />
      </span>
    </button>
    <button
      type="button"
      class="source-row"
      class:active={reader.showTafsir}
      tabindex={reader.settingsOpen ? 0 : -1}
      onclick={() => reader.toggleTafsir()}
    >
      <span>Тафсир · ас-Саади</span>
      <span class="check-pop" class:shown={reader.showTafsir} aria-hidden="true">
        <Icon name="check" size={14} />
      </span>
    </button>
  </div>

  <div class="divider"></div>

  <div class="group">
    <div class="label-row">
      <span class="label">Аудио</span>
      {#if offlineAudio.downloadedCount > 0 && !offlineAudio.downloading}
        <button
          type="button"
          class="reset-link"
          class:danger={confirmClear}
          tabindex={reader.settingsOpen ? 0 : -1}
          onclick={onClearClick}
        >
          {confirmClear ? 'Точно удалить?' : 'Очистить'}
        </button>
      {/if}
    </div>

    <div class="segmented">
      <span
        class="seg-thumb two"
        style={`transform: translate3d(${reciterIdx * 100}%, 0, 0)`}
        aria-hidden="true"
      ></span>
      {#each RECITER_LIST as rec (rec.id)}
        <button
          type="button"
          class="seg-btn reciter-btn"
          class:active={reader.reciter === rec.id}
          tabindex={reader.settingsOpen ? 0 : -1}
          onclick={() => selectReciter(rec.id)}
        >
          <span>{rec.nameRu}</span>
        </button>
      {/each}
    </div>

    {#if offlineAudio.isComplete}
      <div class="offline-done">
        <span>Офлайн · {offlineAudio.formattedSize}</span>
        <Icon name="check" size={14} />
      </div>
    {:else if offlineAudio.downloading}
      <button
        type="button"
        class="offline-btn active"
        tabindex={reader.settingsOpen ? 0 : -1}
        onclick={() => offlineAudio.pause()}
      >
        <span class="offline-row">
          <span>
            Загрузка · {offlineAudio.formattedSize} (<AnimatedNumber value={offlineAudio.percent} />%)
          </span>
          <span class="offline-action">Пауза</span>
        </span>
        <span class="offline-bar">
          <span class="offline-fill" style={`width: ${offlineAudio.percent}%`}></span>
        </span>
      </button>
    {:else}
      <button
        type="button"
        class="offline-btn"
        disabled={!meta}
        tabindex={reader.settingsOpen ? 0 : -1}
        onclick={() => {
          if (meta) void offlineAudio.startAll(meta, reader.reciter);
        }}
      >
        <span class="offline-row">
          <span>
            {#if offlineAudio.downloadedCount > 0}
              Скачать всё · {offlineAudio.formattedSize} (<AnimatedNumber value={offlineAudio.percent} />%)
            {:else}
              Скачать всё ({activeReciterInfo.approxSize})
            {/if}
          </span>
        </span>
      </button>
    {/if}

    {#if offlineAudio.error}
      <div class="offline-err">{offlineAudio.error}</div>
    {/if}
  </div>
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
    transition: opacity var(--dur-scrim) var(--ease-out);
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

  .settings-shell {
    position: fixed;
    top: var(--topbar-h);
    right: 8px;
    z-index: 56;
    --dock-w: 280px;
    width: 0px;
    height: 0px;
    overflow: visible;
    pointer-events: none;
    contain: layout style;
    transition:
      width var(--dur-panel) var(--ease-out),
      height var(--dur-panel) var(--ease-out);
    will-change: width, height;
  }

  .settings-shell.open {
    width: var(--dock-w);
    height: min(var(--dock-h, 360px), calc(100dvh - var(--topbar-h) - 16px));
    pointer-events: auto;
  }

  .settings-mask {
    position: relative;
    width: 100%;
    height: 100%;
    background: var(--surface);
    border-radius: 0 0 0 12px;
    overflow: hidden;
  }

  .settings-body {
    position: absolute;
    top: 0;
    right: 0;
    width: var(--dock-w);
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
    transform-origin: top right;
    transform: scale(0);
    transition: transform 95ms var(--ease-out);
  }

  .settings-shell.open .dock-fillet {
    transform: scale(1);
    transition: transform 120ms var(--ease-out);
  }

  .fillet-tl {
    top: 0;
    left: -10px;
  }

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

  .reset-link.danger {
    color: #c43b3b;
    background: color-mix(in srgb, #c43b3b 12%, transparent);
  }

  .divider {
    height: 1px;
    background: var(--edge-subtle);
    margin: 0 -2px;
  }

  .segmented {
    position: relative;
    display: grid;
    grid-template-columns: 1fr 1fr;
    gap: 0;
    padding: 3px;
    border-radius: var(--r-control);
    background: var(--canvas);
  }

  .segmented.three {
    grid-template-columns: 1fr 1fr 1fr;
  }

  .seg-thumb {
    position: absolute;
    top: 3px;
    bottom: 3px;
    left: 3px;
    border-radius: 6px;
    background: var(--surface);
    box-shadow: 0 1px 3px rgba(0, 0, 0, 0.1);
    transition: transform 280ms cubic-bezier(0.2, 1.08, 0.32, 1);
    will-change: transform;
    pointer-events: none;
  }

  .seg-thumb.two {
    width: calc((100% - 6px) / 2);
  }

  .seg-thumb.three {
    width: calc((100% - 6px) / 3);
  }

  .seg-btn {
    position: relative;
    z-index: 1;
    display: inline-flex;
    align-items: center;
    justify-content: center;
    gap: 6px;
    height: 30px;
    border-radius: 6px;
    font-size: 12.5px;
    font-weight: 500;
    color: var(--text-2);
    transition: color 180ms var(--ease-out), transform 110ms var(--ease-out);
  }

  .seg-btn:hover {
    color: var(--text);
  }

  .seg-btn:active {
    transform: scale(0.95);
  }

  .seg-btn.active {
    color: var(--text);
  }

  .reciter-btn {
    font-size: 11.5px;
    padding: 0 6px;
    white-space: nowrap;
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

  .source-row:active {
    transform: scale(0.985);
  }

  .check-pop {
    display: inline-flex;
    align-items: center;
    justify-content: center;
    opacity: 0;
    transform: scale(0.55);
    transition:
      opacity 170ms var(--ease-out),
      transform 220ms cubic-bezier(0.2, 1.15, 0.32, 1);
  }

  .check-pop.shown {
    opacity: 1;
    transform: scale(1);
  }

  .offline-btn {
    width: 100%;
    padding: 8px 10px;
    border-radius: 6px;
    background: var(--canvas);
    color: var(--text);
    font-size: 12px;
    font-weight: 500;
    display: flex;
    flex-direction: column;
    gap: 6px;
    text-align: left;
    transition: background-color 110ms var(--ease-out);
  }

  .offline-btn:hover {
    background: var(--hover);
  }

  .offline-btn.active {
    background: var(--accent-bg);
    color: var(--accent);
  }

  .offline-row {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 8px;
  }

  .offline-action {
    font-size: 11px;
    opacity: 0.85;
  }

  .offline-bar {
    width: 100%;
    height: 3px;
    border-radius: 999px;
    background: var(--surface);
    overflow: hidden;
  }

  .offline-fill {
    display: block;
    height: 100%;
    background: var(--accent);
    transition: width 160ms linear;
  }

  .offline-done {
    display: flex;
    align-items: center;
    justify-content: space-between;
    padding: 7px 8px;
    border-radius: 6px;
    background: var(--accent-bg);
    color: var(--accent);
    font-size: 12px;
    font-weight: 500;
  }

  .offline-err {
    font-size: 11px;
    color: #c43b3b;
  }

  @media (max-height: 520px) {
    .settings-scrim {
      top: 46px;
      background: var(--scrim);
    }

    .settings-shell {
      top: 46px;
      right: 0;
    }

    .settings-shell.open {
      height: min(var(--dock-h, 320px), calc(100dvh - 54px));
    }

    .settings-mask {
      overflow-y: auto;
    }

    .fillet-br {
      display: none;
    }
  }

  @media (max-width: 720px) {
    .settings-scrim {
      top: 52px;
    }

    .settings-shell {
      top: 52px;
      right: 0;
      --dock-w: min(300px, calc(100vw - 24px));
    }

    .settings-shell.open {
      height: min(var(--dock-h, 340px), calc(100dvh - 64px));
    }

    .settings-mask {
      overflow-y: auto;
    }

    .settings-body {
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
