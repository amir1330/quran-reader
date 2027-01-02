<script lang="ts">
  import {
    loadAyahV2Codes,
    loadRussianTranslation,
    loadTafsirJuzForPage,
    lookupTafsirSaadi,
  } from '../lib/data';
  import { audioPlayer } from '../lib/audio.svelte';
  import { RECITERS } from '../lib/audio-url';
  import { reader } from '../lib/state.svelte';
  import {
    ensureTajweedFontCss,
    getTajweedFontFamily,
    preloadTajweedFont,
  } from '../lib/tajweed-font';
  import { tooltip } from '../lib/tooltip';
  import type { ActiveAyah, MetaData } from '../lib/types';
  import AnimatedNumber from './AnimatedNumber.svelte';
  import Icon from './Icon.svelte';

  interface Props {
    meta: MetaData;
    getNeighborAyah: (delta: -1 | 1) => ActiveAyah | null;
    onStepAyah: (delta: -1 | 1) => void;
    onPlayAyah: (s: number, a: number) => void;
  }

  let { meta, getNeighborAyah, onStepAyah, onPlayAyah }: Props = $props();

  // Use $state.raw so Svelte 5 never wraps 6,236-entry dictionaries in deep reactive Proxies
  let translationMap = $state.raw<Record<string, string> | null>(null);
  let tafsirMap = $state.raw<Record<string, string> | null>(null);
  let loadedTafsirPage = 0;
  let v2CodesMap = $state.raw<Record<string, [number, string]> | null>(null);
  let loading = $state(false);
  let copied = $state(false);
  let copyBurstKey = $state(0);
  let favBurstKey = $state(0);
  let bodyEl = $state<HTMLDivElement | null>(null);
  let carouselEl = $state<HTMLDivElement | null>(null);
  let panelEl = $state<HTMLDivElement | null>(null);
  let scrimEl = $state<HTMLDivElement | null>(null);

  // Keep last displayed ayah briefly during close transition so content never disappears mid-fade
  let displayAyah = $state<ActiveAyah | null>(null);
  const isOpen = $derived(Boolean(reader.activeAyah));

  $effect(() => {
    if (reader.activeAyah) {
      displayAyah = reader.activeAyah;
      // Clear any inline drag transform when opening
      if (panelEl) {
        panelEl.style.transition = '';
        panelEl.style.transform = '';
      }
      if (scrimEl) {
        scrimEl.style.transition = '';
        scrimEl.style.opacity = '';
      }
    }
  });

  $effect(() => {
    const _key = displayAyah ? `${displayAyah.s}:${displayAyah.a}` : '';
    if (_key) {
      favBurstKey = 0;
      if (bodyEl) {
        bodyEl.scrollTop = 0;
        const slots = bodyEl.querySelectorAll<HTMLElement>('.ayah-slot');
        for (const s of slots) s.scrollTop = 0;
      }
    }
  });

  function loadModalData(pageNum: number) {
    const needTr = !translationMap;
    const needV2 = !v2CodesMap;
    const needTf = reader.showTafsir && (!tafsirMap || loadedTafsirPage !== pageNum);
    if (!needTr && !needV2 && !needTf) return;

    if (needTr || needV2) loading = true;
    Promise.all([
      needTr ? loadRussianTranslation() : Promise.resolve(translationMap),
      needTf ? loadTafsirJuzForPage(pageNum) : Promise.resolve(tafsirMap),
      needV2 ? loadAyahV2Codes() : Promise.resolve(v2CodesMap),
    ])
      .then(([tr, tf, v2]) => {
        translationMap = tr;
        if (tf) {
          tafsirMap = tf;
          loadedTafsirPage = pageNum;
        }
        v2CodesMap = v2;
      })
      .finally(() => {
        loading = false;
      });
  }

  // Strictly on-demand: load only translation + current Juz tafsir (~300KB) when modal opens!
  $effect(() => {
    const a = reader.activeAyah;
    const _showTf = reader.showTafsir;
    if (a) {
      loadModalData(a.page);
      preloadTajweedFont(a.page);
    }
  });

  const activeSurah = $derived(displayAyah ? meta.surahs[displayAyah.s - 1] : null);
  const verseKey = $derived(displayAyah ? `${displayAyah.s}:${displayAyah.a}` : '');
  const isFav = $derived(verseKey ? reader.isFavorite(verseKey) : false);
  const isPlayingThis = $derived(Boolean(verseKey && audioPlayer.playing && audioPlayer.currentKey === verseKey));

  const nextAyah = $derived(reader.activeAyah ? getNeighborAyah(1) : null);
  const prevAyah = $derived(reader.activeAyah ? getNeighborAyah(-1) : null);

  function getAyahView(ayah: ActiveAyah | null) {
    if (!ayah) return null;
    const key = `${ayah.s}:${ayah.a}`;
    const v2 = v2CodesMap ? (v2CodesMap[key] ?? null) : null;
    const fontPage = v2 ? v2[0] : ayah.page;
    let glyphs = '';
    if (v2) {
      const tokens = v2[1].trim().split(' ');
      glyphs = tokens.length > 1 ? tokens.slice(0, -1).join(' ') : v2[1];
    }
    return {
      ayah,
      key,
      fontPage,
      glyphs,
      useV4: Boolean(fontPage && glyphs),
      fontFamily: fontPage ? `'${getTajweedFontFamily(fontPage)}', var(--font-mushaf-modal)` : '',
      translation: translationMap ? (translationMap[key] ?? '') : '',
      tafsir: lookupTafsirSaadi(tafsirMap, ayah.s, ayah.a),
    };
  }

  const curView = $derived(getAyahView(displayAyah));
  const nextView = $derived(getAyahView(nextAyah));
  const prevView = $derived(getAyahView(prevAyah));

  $effect(() => {
    const pagesToEnsure = [curView?.fontPage, nextView?.fontPage, prevView?.fontPage];
    for (const fp of pagesToEnsure) {
      if (fp) {
        ensureTajweedFontCss(fp);
        preloadTajweedFont(fp);
      }
    }
  });

  async function copyAyah() {
    if (!displayAyah || !activeSurah || !curView) return;
    const parts = [
      displayAyah.text,
      reader.showTranslation && curView.translation ? curView.translation : '',
      reader.showTafsir && curView.tafsir ? `Тафсир (ас-Саади):\n${curView.tafsir.text}` : '',
      `— Коран, ${activeSurah.nameRu} (${verseKey})`,
    ].filter(Boolean);
    try {
      await navigator.clipboard.writeText(parts.join('\n\n'));
      copied = true;
      copyBurstKey += 1;
      setTimeout(() => (copied = false), 1400);
    } catch {
      reader.showToast('Не удалось скопировать');
    }
  }

  // ---- True 1-motion Mobile Gestures: drag down to dismiss + 3-slot ViewPager horizontal ayah swipe ----
  let sheetGesture: 'none' | 'pending' | 'dismiss' | 'swipe-x' | 'scroll' = 'none';
  let touchStartX = 0;
  let touchStartY = 0;
  let touchStartAt = 0;
  let currentDragY = 0;
  let currentDragX = 0;
  let startedInHeader = false;
  let ayahSettling = false;

  const isMobileViewport = () => typeof window !== 'undefined' && window.innerWidth <= 720;

  function settleAyahCarousel(targetPercent: string, durationMs: number, onDone?: () => void) {
    if (!carouselEl) {
      onDone?.();
      return;
    }
    const el = carouselEl;
    ayahSettling = true;
    let finished = false;
    const finish = () => {
      if (finished) return;
      finished = true;
      el.removeEventListener('transitionend', onEnd);
      if (onDone) onDone();
      requestAnimationFrame(() => {
        el.style.transition = 'none';
        el.style.transform = 'translate3d(-33.3333%, 0, 0)';
        ayahSettling = false;
      });
    };
    const onEnd = (ev: TransitionEvent) => {
      if (ev.target === el && ev.propertyName === 'transform') finish();
    };
    el.addEventListener('transitionend', onEnd);
    el.style.transition = `transform ${durationMs}ms cubic-bezier(0.22, 1, 0.36, 1)`;
    el.style.transform = `translate3d(${targetPercent}, 0, 0)`;
    setTimeout(finish, durationMs + 40);
  }

  function resetSheetDismiss(animate: boolean) {
    if (panelEl) {
      panelEl.style.transition = animate ? 'transform 190ms cubic-bezier(0.22, 1, 0.36, 1)' : 'none';
      panelEl.style.transform = 'translate3d(0, 0, 0)';
    }
    if (scrimEl) {
      scrimEl.style.transition = animate ? 'opacity 190ms ease-out' : 'none';
      scrimEl.style.opacity = '';
    }
    if (animate) {
      setTimeout(() => {
        if (panelEl) {
          panelEl.style.transition = '';
          panelEl.style.transform = '';
        }
        if (scrimEl) scrimEl.style.transition = '';
      }, 200);
    }
  }

  function onSheetTouchStart(e: TouchEvent) {
    if (e.touches.length !== 1 || ayahSettling) {
      sheetGesture = 'none';
      return;
    }
    const t = e.touches[0];
    const target = e.target as HTMLElement | null;
    if (target?.closest('button')) {
      sheetGesture = 'none';
      return;
    }
    touchStartX = t.clientX;
    touchStartY = t.clientY;
    touchStartAt = Date.now();
    currentDragY = 0;
    currentDragX = 0;
    startedInHeader = Boolean(target?.closest('.sheet-handle, .panel-head'));
    sheetGesture = 'pending';
  }

  function onSheetTouchMove(e: TouchEvent) {
    if (sheetGesture === 'none' || sheetGesture === 'scroll' || e.touches.length !== 1) return;
    const t = e.touches[0];
    const dx = t.clientX - touchStartX;
    const dy = t.clientY - touchStartY;

    if (sheetGesture === 'pending') {
      if (Math.hypot(dx, dy) < 8) return;
      const activeSlot = bodyEl?.querySelectorAll<HTMLElement>('.ayah-slot')[1] ?? null;
      const atTop = activeSlot ? activeSlot.scrollTop <= 1 : (bodyEl ? bodyEl.scrollTop <= 1 : true);
      if (Math.abs(dx) > Math.abs(dy) * 1.15) {
        sheetGesture = 'swipe-x';
      } else if (dy > 0 && isMobileViewport() && (startedInHeader || atTop)) {
        sheetGesture = 'dismiss';
      } else {
        sheetGesture = 'scroll';
        return;
      }
    }

    if (sheetGesture === 'dismiss') {
      e.preventDefault();
      currentDragY = Math.max(0, dy);
      if (panelEl) {
        panelEl.style.transition = 'none';
        panelEl.style.transform = `translate3d(0, ${currentDragY.toFixed(1)}px, 0)`;
      }
      if (scrimEl) {
        scrimEl.style.transition = 'none';
        const fade = Math.max(0, 1 - currentDragY / 380);
        scrimEl.style.opacity = fade.toFixed(3);
      }
    } else if (sheetGesture === 'swipe-x') {
      e.preventDefault();
      const blocked = (dx > 0 && !nextAyah) || (dx < 0 && !prevAyah);
      const effDx = blocked ? dx * 0.22 : dx;
      currentDragX = dx;
      if (carouselEl) {
        carouselEl.style.transition = 'none';
        carouselEl.style.transform = `translate3d(calc(-33.3333% + ${effDx.toFixed(1)}px), 0, 0)`;
      }
    }
  }

  function onSheetTouchEnd() {
    if (sheetGesture === 'none' || sheetGesture === 'scroll' || sheetGesture === 'pending') {
      sheetGesture = 'none';
      return;
    }
    const dt = Math.max(1, Date.now() - touchStartAt);

    if (sheetGesture === 'dismiss') {
      const velocityY = currentDragY / dt;
      if (currentDragY > 78 || (currentDragY > 28 && velocityY > 0.42)) {
        if (panelEl) {
          panelEl.style.transition = 'transform 180ms cubic-bezier(0.22, 1, 0.36, 1)';
          panelEl.style.transform = 'translate3d(0, 100%, 0)';
        }
        if (scrimEl) {
          scrimEl.style.transition = 'opacity 170ms ease-out';
          scrimEl.style.opacity = '0';
        }
        setTimeout(() => reader.closeAyah(), 170);
      } else {
        resetSheetDismiss(true);
      }
    } else if (sheetGesture === 'swipe-x') {
      const velocityX = Math.abs(currentDragX) / dt;
      const shouldStep =
        Math.abs(currentDragX) > 48 || (Math.abs(currentDragX) > 22 && velocityX > 0.35);
      if (shouldStep) {
        const dir = currentDragX > 0 ? 'right' : 'left';
        const hasNeighbor = dir === 'right' ? Boolean(nextAyah) : Boolean(prevAyah);
        if (hasNeighbor) {
          const dur = velocityX > 0.75 ? 165 : velocityX > 0.35 ? 195 : 225;
          settleAyahCarousel(dir === 'right' ? '0%' : '-66.6667%', dur, () => {
            onStepAyah(dir === 'right' ? 1 : -1);
          });
          sheetGesture = 'none';
          return;
        }
      }
      settleAyahCarousel('-33.3333%', 195);
    }

    sheetGesture = 'none';
  }
</script>

<!-- svelte-ignore a11y_click_events_have_key_events a11y_no_static_element_interactions -->
<div
  bind:this={scrimEl}
  class="scrim"
  class:open={isOpen}
  onclick={() => reader.closeAyah()}
  aria-hidden={!isOpen}
>
  <div
    bind:this={panelEl}
    class="panel"
    class:open={isOpen}
    role="dialog"
    aria-modal="true"
    aria-label={activeSurah && displayAyah ? `${activeSurah.nameRu}, аят ${displayAyah.a}` : 'Аят'}
    onclick={(e) => e.stopPropagation()}
    ontouchstart={onSheetTouchStart}
    ontouchmove={onSheetTouchMove}
    ontouchend={onSheetTouchEnd}
    ontouchcancel={onSheetTouchEnd}
  >
    {#if displayAyah && activeSurah && curView}
      <div class="sheet-handle" aria-hidden="true"><span></span></div>

      <!-- Fixed top header -->
      <header class="panel-head">
        <div class="eyebrow">
          {activeSurah.nameRu.toUpperCase()} · АЯТ <AnimatedNumber value={displayAyah.a} />
        </div>
        <div class="actions">
          <button
            type="button"
            class="icon-btn"
            class:fav-active={isPlayingThis}
            tabindex={isOpen ? 0 : -1}
            onclick={() => {
              if (displayAyah) onPlayAyah(displayAyah.s, displayAyah.a);
            }}
            use:tooltip={{
              text: isPlayingThis ? 'Пауза' : `Слушать · ${RECITERS[reader.reciter].nameRu}`,
              side: 'top',
            }}
            aria-label={isPlayingThis ? 'Пауза' : 'Слушать аят'}
          >
            {#key isPlayingThis}
              <span class="play-glyph">
                <Icon name={isPlayingThis ? 'pause' : 'play'} size={15} />
              </span>
            {/key}
          </button>

          <button
            type="button"
            class="icon-btn fav-btn"
            class:fav-active={isFav}
            tabindex={isOpen ? 0 : -1}
            onclick={() => {
              const adding = !isFav;
              reader.toggleFavorite(verseKey);
              if (adding) favBurstKey += 1;
            }}
            use:tooltip={{
              text: isFav ? 'Убрать из избранного' : 'В избранное',
              side: 'top',
            }}
            aria-label={isFav ? 'Убрать из избранного' : 'Добавить в избранное'}
          >
            {#key favBurstKey}
              <span class="star-wrap" class:pop={favBurstKey > 0 && isFav}>
                <Icon name={isFav ? 'star-filled' : 'star'} size={16} />
              </span>
              {#if favBurstKey > 0 && isFav}
                <span class="sparks" aria-hidden="true">
                  <i style="--a: 0deg"></i>
                  <i style="--a: 60deg"></i>
                  <i style="--a: 120deg"></i>
                  <i style="--a: 180deg"></i>
                  <i style="--a: 240deg"></i>
                  <i style="--a: 300deg"></i>
                </span>
              {/if}
            {/key}
          </button>

          <button
            type="button"
            class="icon-btn copy-btn"
            class:copy-active={copied}
            tabindex={isOpen ? 0 : -1}
            onclick={copyAyah}
            use:tooltip={{ text: copied ? 'Скопировано' : 'Копировать', side: 'top' }}
            aria-label="Копировать аят"
          >
            {#key copyBurstKey}
              <span class="copy-wrap" class:pop={copied}>
                <Icon name={copied ? 'check' : 'copy'} size={16} />
              </span>
              {#if copied}
                <span class="copy-ring" aria-hidden="true"></span>
              {/if}
            {/key}
          </button>

          <button
            type="button"
            class="icon-btn close-btn"
            tabindex={isOpen ? 0 : -1}
            onclick={() => reader.closeAyah()}
            use:tooltip={{ text: 'Закрыть', shortcut: 'Esc', side: 'top' }}
            aria-label="Закрыть"
          >
            <Icon name="close" size={17} />
          </button>
        </div>
      </header>

      <!-- Scrollable middle content with true 3-slot horizontal ViewPager track -->
      <div bind:this={bodyEl} class="panel-body" style={`--mfs: ${reader.modalFontScale};`}>
        <div bind:this={carouselEl} class="ayah-carousel">
          {#each [nextView, curView, prevView] as slotView, slotIdx (slotIdx)}
            <div class="ayah-slot" class:is-current={slotIdx === 1}>
              {#if slotView}
                {#if slotView.useV4}
                  <div
                    class="arabic-text qcf-v4"
                    dir="rtl"
                    lang="ar"
                    style={`font-family: ${slotView.fontFamily};`}
                  >
                    {slotView.glyphs}
                  </div>
                {:else}
                  <div class="arabic-text" dir="rtl" lang="ar">
                    {slotView.ayah.text}
                  </div>
                {/if}

                {#if reader.showTranslation}
                  <div class="divider"></div>
                  <div class="section">
                    <div class="section-label">СМЫСЛОВОЙ ПЕРЕВОД · КУЛИЕВ</div>
                    {#if loading && !slotView.translation}
                      <p class="body-text muted">Загрузка перевода…</p>
                    {:else if slotView.translation}
                      <p class="body-text">{slotView.translation}</p>
                    {:else}
                      <p class="body-text muted">Перевод недоступен</p>
                    {/if}
                  </div>
                {/if}

                {#if reader.showTafsir && (slotView.tafsir || loading)}
                  <div class="divider"></div>
                  <div class="section">
                    <div class="section-label">ТАФСИР · АС-СААДИ</div>
                    {#if loading && !slotView.tafsir}
                      <p class="body-text muted">Загрузка тафсира…</p>
                    {:else if slotView.tafsir}
                      <div class="tafsir-text">{slotView.tafsir.text}</div>
                    {/if}
                  </div>
                {/if}
              {/if}
            </div>
          {/each}
        </div>
      </div>

      <!-- Fixed bottom footer -->
      <footer class="panel-foot">
        <button
          type="button"
          class="arrow-btn"
          tabindex={isOpen ? 0 : -1}
          onclick={() => onStepAyah(1)}
          use:tooltip={{ text: 'Следующий аят', shortcut: '←', side: 'top' }}
          aria-label="Следующий аят"
        >
          <Icon name="chevron-left" size={18} />
        </button>

        <span class="meta-page">Стр. <AnimatedNumber value={displayAyah.page} /></span>

        <button
          type="button"
          class="arrow-btn"
          tabindex={isOpen ? 0 : -1}
          onclick={() => onStepAyah(-1)}
          use:tooltip={{ text: 'Предыдущий аят', shortcut: '→', side: 'top' }}
          aria-label="Предыдущий аят"
        >
          <Icon name="chevron-right" size={18} />
        </button>
      </footer>
    {/if}
  </div>
</div>

<style>
  .scrim {
    position: fixed;
    inset: 0;
    z-index: 80;
    background: var(--scrim);
    display: flex;
    align-items: center;
    justify-content: center;
    padding: 24px;
    opacity: 0;
    pointer-events: none;
    transition: opacity var(--dur-scrim) var(--ease-out);
    will-change: opacity;
    backface-visibility: hidden;
  }

  .scrim.open {
    opacity: 1;
    pointer-events: auto;
  }

  .panel {
    width: min(650px, 100%);
    height: min(76vh, 660px);
    max-height: min(84vh, 740px);
    background: var(--surface-elevated);
    border: 1px solid var(--edge);
    border-radius: var(--r-panel);
    box-shadow: 0 20px 56px rgba(0, 0, 0, 0.22);
    display: flex;
    flex-direction: column;
    overflow: hidden;
    transform: translate3d(0, 10px, 0) scale(0.96);
    opacity: 0;
    transition:
      transform var(--dur-panel) var(--ease-out),
      opacity var(--dur-scrim) var(--ease-out);
    will-change: transform, opacity;
    backface-visibility: hidden;
  }

  .panel.open {
    transform: translate3d(0, 0, 0) scale(1);
    opacity: 1;
  }

  .panel-head {
    flex: 0 0 auto;
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 12px;
    padding: 16px 22px 12px;
    border-bottom: 1px solid var(--edge);
    background: var(--surface-elevated);
  }

  .eyebrow {
    font-size: 11px;
    font-weight: 600;
    letter-spacing: 0.06em;
    color: var(--accent);
  }

  .actions {
    display: flex;
    align-items: center;
    gap: 4px;
  }

  .icon-btn,
  .arrow-btn {
    width: 34px;
    height: 34px;
    border-radius: var(--r-control);
    display: inline-flex;
    align-items: center;
    justify-content: center;
    color: var(--text-2);
    transition: background-color 110ms var(--ease-out), color 110ms var(--ease-out);
  }

  .icon-btn:hover,
  .arrow-btn:hover {
    background: var(--hover);
    color: var(--text);
  }

  .icon-btn:active,
  .arrow-btn:active {
    transform: scale(0.88);
  }

  .close-btn {
    transition: background-color 120ms var(--ease-out), color 120ms var(--ease-out), transform 200ms var(--ease-out);
  }

  .close-btn:hover {
    transform: rotate(90deg);
  }

  .close-btn:active {
    transform: rotate(90deg) scale(0.86);
  }

  .play-glyph {
    display: inline-flex;
    align-items: center;
    justify-content: center;
    animation: play-morph 200ms cubic-bezier(0.2, 1.15, 0.32, 1);
  }

  @keyframes play-morph {
    0% {
      opacity: 0;
      transform: scale(0.62) rotate(-18deg);
    }
    100% {
      opacity: 1;
      transform: scale(1) rotate(0deg);
    }
  }

  .icon-btn.fav-active,
  .icon-btn.copy-active {
    color: var(--accent);
  }

  .fav-btn,
  .copy-btn {
    position: relative;
    overflow: visible;
  }

  .star-wrap,
  .copy-wrap {
    display: inline-flex;
    align-items: center;
    justify-content: center;
  }

  .star-wrap.pop,
  .copy-wrap.pop {
    animation: star-pop 320ms cubic-bezier(0.22, 1, 0.36, 1);
  }

  .copy-ring {
    position: absolute;
    top: 50%;
    left: 50%;
    width: 18px;
    height: 18px;
    margin: -9px 0 0 -9px;
    border-radius: 50%;
    border: 1.5px solid var(--accent);
    pointer-events: none;
    animation: copy-ring-pulse 360ms cubic-bezier(0.16, 1, 0.3, 1) forwards;
  }

  @keyframes copy-ring-pulse {
    0% {
      opacity: 0.85;
      transform: scale(0.65);
    }
    100% {
      opacity: 0;
      transform: scale(1.75);
    }
  }

  @keyframes star-pop {
    0% {
      transform: scale(0.72);
      opacity: 0.7;
    }
    45% {
      transform: scale(1.24);
      opacity: 1;
    }
    100% {
      transform: scale(1);
      opacity: 1;
    }
  }

  .sparks {
    position: absolute;
    inset: 0;
    pointer-events: none;
  }

  .sparks i {
    position: absolute;
    top: 50%;
    left: 50%;
    width: 3px;
    height: 3px;
    margin: -1.5px 0 0 -1.5px;
    border-radius: 50%;
    background: var(--accent);
    animation: spark-burst 380ms cubic-bezier(0.16, 1, 0.3, 1) forwards;
  }

  @keyframes spark-burst {
    0% {
      opacity: 0.95;
      transform: rotate(var(--a)) translateY(-6px) scale(1);
    }
    100% {
      opacity: 0;
      transform: rotate(var(--a)) translateY(-16px) scale(0.15);
    }
  }

  .panel-body {
    flex: 1 1 auto;
    min-height: 0;
    overflow: hidden;
  }

  .ayah-carousel {
    display: flex;
    width: 300%;
    height: 100%;
    transform: translate3d(-33.3333%, 0, 0);
    will-change: transform;
    backface-visibility: hidden;
  }

  .ayah-slot {
    flex: 0 0 33.3333%;
    width: 33.3333%;
    height: 100%;
    min-width: 0;
    overflow-y: auto;
    overflow-x: hidden;
    overscroll-behavior-y: contain;
    padding: 20px 26px 22px;
  }

  .arabic-text {
    margin: 2px 0 18px;
    font-family: var(--font-mushaf-modal);
    font-size: calc(32px * var(--mfs, 1));
    line-height: 2.15;
    color: var(--text);
    -webkit-user-select: text;
    user-select: text;
  }

  .arabic-text.qcf-v4 {
    font-size: calc(34px * var(--mfs, 1));
    line-height: 2.05;
  }

  /* Universal Dark Mode Tajweed (works identically on WebKitGTK Linux & Android WebView):
     inverts black ink to crisp #ededed white while hue-rotate(180deg) preserves exact Tajweed hues! */
  :global(:root[data-theme='dark']) .arabic-text.qcf-v4 {
    filter: invert(0.93) hue-rotate(180deg) saturate(1.15);
  }

  .divider {
    height: 1px;
    background: var(--edge);
    margin: 16px 0;
  }

  .section-label {
    font-size: 10.5px;
    font-weight: 600;
    letter-spacing: 0.06em;
    color: var(--text-2);
    margin-bottom: 8px;
  }

  .body-text {
    margin: 0;
    font-size: calc(15px * var(--mfs, 1));
    line-height: 1.62;
    color: var(--text);
    -webkit-user-select: text;
    user-select: text;
  }

  .body-text.muted {
    color: var(--text-2);
  }

  .tafsir-text {
    font-size: calc(14px * var(--mfs, 1));
    line-height: 1.68;
    color: var(--text);
    white-space: pre-line;
    -webkit-user-select: text;
    user-select: text;
  }

  .panel-foot {
    flex: 0 0 auto;
    padding: 10px 22px;
    border-top: 1px solid var(--edge);
    background: var(--surface-elevated);
    display: flex;
    align-items: center;
    justify-content: space-between;
  }

  .meta-page {
    font-size: 12px;
    color: var(--text-2);
  }

  .sheet-handle {
    display: none;
  }

  /* Mobile bottom sheet (<= 720px) */
  @media (max-height: 520px) {
    .scrim {
      padding: 10px 16px;
    }

    .panel {
      height: 88dvh;
      max-height: 88dvh;
    }
  }

  @media (max-width: 720px) {
    .scrim {
      align-items: flex-end;
      padding: 0;
    }

    .panel {
      width: 100%;
      height: 76dvh;
      max-height: 82dvh;
      border-radius: 20px 20px 0 0;
      border-left: none;
      border-right: none;
      border-bottom: none;
      transform: translate3d(0, 100%, 0);
      opacity: 1;
      transition: transform 220ms cubic-bezier(0.22, 1, 0.36, 1);
    }

    .panel-body {
      overflow: hidden;
    }

    .ayah-carousel {
      height: 100%;
    }

    .ayah-slot {
      height: 100%;
      overflow-y: auto;
      overscroll-behavior-y: contain;
      -webkit-overflow-scrolling: touch;
      contain: layout paint;
    }

    .panel.open {
      transform: translate3d(0, 0, 0);
      opacity: 1;
    }

    .sheet-handle {
      display: flex;
      justify-content: center;
      padding: 10px 0 2px;
      background: var(--surface-elevated);
    }

    .sheet-handle span {
      width: 36px;
      height: 4px;
      border-radius: 999px;
      background: var(--edge);
    }

    .panel-head {
      padding: 8px 16px 10px;
    }

    .ayah-slot {
      padding: 16px 18px 20px;
    }

    .arabic-text.qcf-v4 {
      font-size: calc(30px * var(--mfs, 1));
    }

    .icon-btn,
    .arrow-btn {
      width: 42px;
      height: 42px;
      border-radius: 10px;
    }

    .panel-foot {
      padding: 10px 16px 14px;
    }
  }
</style>
