<script lang="ts">
  import {
    loadAyahV2Codes,
    loadRussianTranslation,
    loadTafsirSaadi,
    lookupTafsirSaadi,
  } from '../lib/data';
  import { directionalPop, scrimFade } from '../lib/motion';
  import { reader } from '../lib/state.svelte';
  import {
    ensureTajweedFontCss,
    getTajweedDarkPaletteName,
    getTajweedFontFamily,
    preloadTajweedFont,
  } from '../lib/tajweed-font';
  import { tooltip } from '../lib/tooltip';
  import type { MetaData } from '../lib/types';
  import Icon from './Icon.svelte';

  interface Props {
    meta: MetaData;
    onStepAyah: (delta: -1 | 1) => void;
  }

  let { meta, onStepAyah }: Props = $props();

  let translationMap = $state<Record<string, string> | null>(null);
  let tafsirMap = $state<Record<string, string> | null>(null);
  let v2CodesMap = $state<Record<string, [number, string]> | null>(null);
  let loading = $state(false);
  let copied = $state(false);
  let bodyEl = $state<HTMLDivElement | null>(null);
  let slideTrackEl = $state<HTMLDivElement | null>(null);
  let panelEl = $state<HTMLDivElement | null>(null);
  let scrimEl = $state<HTMLDivElement | null>(null);

  // ---- Mobile Bottom Sheet Gestures (drag down to dismiss + fluid 1:1 slide-out/slide-in ayah swipe) ----
  let sheetGesture: 'none' | 'pending' | 'dismiss' | 'swipe-x' | 'scroll' = 'none';
  let touchStartX = 0;
  let touchStartY = 0;
  let touchStartAt = 0;
  let currentDragY = 0;
  let currentDragX = 0;
  let startedInHeader = false;
  let ayahSlideAnimating = false;

  const isMobileViewport = () => typeof window !== 'undefined' && window.innerWidth <= 720;

  function resetSheetTransform(animate: boolean) {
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
        if (panelEl) panelEl.style.transition = '';
        if (scrimEl) scrimEl.style.transition = '';
      }, 200);
    }
  }

  function resetTrackTransform(animate: boolean) {
    if (!slideTrackEl) return;
    slideTrackEl.style.transition = animate
      ? 'transform 190ms cubic-bezier(0.22, 1, 0.36, 1), opacity 170ms ease-out'
      : 'none';
    slideTrackEl.style.transform = 'translate3d(0, 0, 0)';
    slideTrackEl.style.opacity = '1';
    if (animate) {
      setTimeout(() => {
        if (slideTrackEl) {
          slideTrackEl.style.transition = '';
          slideTrackEl.style.opacity = '';
        }
      }, 200);
    }
  }

  function animateAyahSwipe(direction: 'right' | 'left', delta: -1 | 1) {
    if (!slideTrackEl || ayahSlideAnimating) {
      onStepAyah(delta);
      return;
    }
    ayahSlideAnimating = true;
    const w = slideTrackEl.clientWidth || 360;
    const outX = direction === 'right' ? w * 0.55 : -w * 0.55;
    const inX = direction === 'right' ? -w * 0.35 : w * 0.35;

    // 1. Glide outgoing ayah smoothly out in swipe direction
    slideTrackEl.style.transition =
      'transform 125ms cubic-bezier(0.22, 1, 0.36, 1), opacity 115ms ease-out';
    slideTrackEl.style.transform = `translate3d(${outX.toFixed(1)}px, 0, 0)`;
    slideTrackEl.style.opacity = '0';

    setTimeout(() => {
      onStepAyah(delta);
      if (!slideTrackEl) {
        ayahSlideAnimating = false;
        return;
      }
      // 2. Position incoming ayah on the opposite side (instant, invisible)
      slideTrackEl.style.transition = 'none';
      slideTrackEl.style.transform = `translate3d(${inX.toFixed(1)}px, 0, 0)`;
      slideTrackEl.style.opacity = '0';

      // 3. Glide incoming ayah smoothly into place
      requestAnimationFrame(() => {
        requestAnimationFrame(() => {
          if (!slideTrackEl) {
            ayahSlideAnimating = false;
            return;
          }
          slideTrackEl.style.transition =
            'transform 200ms cubic-bezier(0.22, 1, 0.36, 1), opacity 180ms ease-out';
          slideTrackEl.style.transform = 'translate3d(0, 0, 0)';
          slideTrackEl.style.opacity = '1';
          setTimeout(() => {
            if (slideTrackEl) {
              slideTrackEl.style.transition = '';
              slideTrackEl.style.opacity = '';
            }
            ayahSlideAnimating = false;
          }, 210);
        });
      });
    }, 120);
  }

  function onSheetTouchStart(e: TouchEvent) {
    if (e.touches.length !== 1 || ayahSlideAnimating) {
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
      if (Math.abs(dx) > Math.abs(dy) * 1.15) {
        sheetGesture = 'swipe-x';
      } else if (dy > 0 && isMobileViewport() && (startedInHeader || (bodyEl ? bodyEl.scrollTop <= 1 : true))) {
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
      currentDragX = dx;
      // Slide ONLY the inner ayah content 1:1 with finger while keeping sheet chrome rock-solid
      if (slideTrackEl) {
        slideTrackEl.style.transition = 'none';
        slideTrackEl.style.transform = `translate3d(${(dx * 0.85).toFixed(1)}px, 0, 0)`;
        const fade = Math.max(0.35, 1 - Math.abs(dx) / 360);
        slideTrackEl.style.opacity = fade.toFixed(3);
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
        setTimeout(() => reader.closeAyah(), 165);
      } else {
        resetSheetTransform(true);
      }
    } else if (sheetGesture === 'swipe-x') {
      const velocityX = Math.abs(currentDragX) / dt;
      if (Math.abs(currentDragX) > 46 || (Math.abs(currentDragX) > 22 && velocityX > 0.35)) {
        // RTL Quran convention: swipe RIGHT -> next ayah, swipe LEFT -> previous ayah
        const dir = currentDragX > 0 ? 'right' : 'left';
        animateAyahSwipe(dir, dir === 'right' ? 1 : -1);
      } else {
        resetTrackTransform(true);
      }
    }

    sheetGesture = 'none';
  }

  $effect(() => {
    const _key = reader.activeAyah ? `${reader.activeAyah.s}:${reader.activeAyah.a}` : '';
    if (_key && bodyEl) {
      bodyEl.scrollTop = 0;
    }
  });

  $effect(() => {
    if (reader.activeAyah && (!translationMap || !tafsirMap || !v2CodesMap) && !loading) {
      loading = true;
      Promise.all([
        translationMap ? Promise.resolve(translationMap) : loadRussianTranslation(),
        tafsirMap ? Promise.resolve(tafsirMap) : loadTafsirSaadi(),
        v2CodesMap ? Promise.resolve(v2CodesMap) : loadAyahV2Codes(),
      ])
        .then(([tr, tf, v2]) => {
          translationMap = tr;
          tafsirMap = tf;
          v2CodesMap = v2;
        })
        .finally(() => {
          loading = false;
        });
    }
  });

  const activeSurah = $derived(
    reader.activeAyah ? meta.surahs[reader.activeAyah.s - 1] : null
  );

  const verseKey = $derived(
    reader.activeAyah ? `${reader.activeAyah.s}:${reader.activeAyah.a}` : ''
  );

  const v2Entry = $derived(
    verseKey && v2CodesMap ? (v2CodesMap[verseKey] ?? null) : null
  );

  const v4FontPage = $derived(v2Entry ? v2Entry[0] : (reader.activeAyah?.page ?? 0));
  // Strip trailing ayah-end rosette glyph (ayah number is already in the modal header)
  const v2Glyphs = $derived(() => {
    if (!v2Entry) return '';
    const tokens = v2Entry[1].trim().split(' ');
    return tokens.length > 1 ? tokens.slice(0, -1).join(' ') : v2Entry[1];
  });

  $effect(() => {
    const fp = v4FontPage;
    if (!fp) return;
    ensureTajweedFontCss(fp);
    preloadTajweedFont(fp);
    if (fp > 1) preloadTajweedFont(fp - 1);
    if (fp < 604) preloadTajweedFont(fp + 1);
  });

  const useV4Font = $derived(Boolean(reader.activeAyah && v4FontPage && v2Glyphs()));

  const v4FontFamily = $derived(
    v4FontPage ? `'${getTajweedFontFamily(v4FontPage)}', var(--font-mushaf-modal)` : ''
  );

  const translationText = $derived(
    verseKey && translationMap ? (translationMap[verseKey] ?? '') : ''
  );

  const tafsirEntry = $derived(
    reader.activeAyah ? lookupTafsirSaadi(tafsirMap, reader.activeAyah.s, reader.activeAyah.a) : null
  );

  const isFav = $derived(verseKey ? reader.isFavorite(verseKey) : false);

  async function copyAyah() {
    if (!reader.activeAyah || !activeSurah) return;
    const parts = [
      reader.activeAyah.text,
      reader.showTranslation ? translationText : '',
      `— Коран, ${activeSurah.nameRu} (${verseKey})`,
    ].filter(Boolean);
    try {
      await navigator.clipboard.writeText(parts.join('\n\n'));
      copied = true;
      reader.showToast('Аят скопирован');
      setTimeout(() => {
        copied = false;
      }, 1400);
    } catch {
      reader.showToast('Не удалось скопировать');
    }
  }
</script>

{#if reader.activeAyah && activeSurah}
  <!-- svelte-ignore a11y_click_events_have_key_events a11y_no_static_element_interactions -->
  <div
    bind:this={scrimEl}
    class="scrim"
    onclick={() => reader.closeAyah()}
    transition:scrimFade={{ duration: 150 }}
  >
    <div
      bind:this={panelEl}
      class="panel"
      role="dialog"
      aria-modal="true"
      aria-label={`${activeSurah.nameRu}, аят ${reader.activeAyah.a}`}
      onclick={(e) => e.stopPropagation()}
      ontouchstart={onSheetTouchStart}
      ontouchmove={onSheetTouchMove}
      ontouchend={onSheetTouchEnd}
      ontouchcancel={onSheetTouchEnd}
      transition:directionalPop={isMobileViewport()
        ? { duration: 185, origin: 'bottom center', y: 56, startScale: 1 }
        : { duration: 175, origin: 'center center', y: 8, startScale: 0.96 }}
    >
      <div class="sheet-handle" aria-hidden="true"><span></span></div>
      <!-- Fixed top header -->
      <header class="panel-head">
        <div class="eyebrow">
          {activeSurah.nameRu.toUpperCase()} · АЯТ {reader.activeAyah.a}
        </div>
        <div class="actions">
          <button
            type="button"
            class="icon-btn"
            class:fav-active={isFav}
            onclick={() => reader.toggleFavorite(verseKey)}
            use:tooltip={{
              text: isFav ? 'Убрать из избранного' : 'В избранное',
              side: 'top',
            }}
            aria-label={isFav ? 'Убрать из избранного' : 'В избранное'}
          >
            <Icon name={isFav ? 'star-filled' : 'star'} size={17} />
          </button>

          <button
            type="button"
            class="icon-btn"
            onclick={copyAyah}
            use:tooltip={{ text: copied ? 'Скопировано' : 'Копировать аят', side: 'top' }}
            aria-label="Копировать аят"
          >
            <Icon name={copied ? 'check' : 'copy'} size={17} />
          </button>

          <button
            type="button"
            class="icon-btn"
            onclick={() => reader.closeAyah()}
            use:tooltip={{ text: 'Закрыть', shortcut: 'Esc', side: 'top' }}
            aria-label="Закрыть"
          >
            <Icon name="close" size={17} />
          </button>
        </div>
      </header>

      <!-- Scrollable middle content ONLY -->
      <div bind:this={bodyEl} class="panel-body" style={`--mfs: ${reader.modalFontScale};`}>
        <div bind:this={slideTrackEl} class="ayah-slide-track">
        {#if useV4Font}
          <div
            class="arabic-text qcf-v4"
            dir="rtl"
            lang="ar"
            style={`font-family: ${v4FontFamily}; font-palette: ${reader.resolvedTheme === 'dark' ? getTajweedDarkPaletteName(v4FontPage) : 'normal'};`}
          >
            {v2Glyphs()}
          </div>
        {:else}
          <div class="arabic-text" dir="rtl" lang="ar">
            {reader.activeAyah.text}
          </div>
        {/if}

        {#if reader.showTranslation}
          <div class="divider"></div>
          <div class="section">
            <div class="section-label">СМЫСЛОВОЙ ПЕРЕВОД · КУЛИЕВ</div>
            {#if loading && !translationText}
              <p class="body-text muted">Загрузка перевода…</p>
            {:else if translationText}
              <p class="body-text">{translationText}</p>
            {:else}
              <p class="body-text muted">Перевод недоступен</p>
            {/if}
          </div>
        {/if}

        {#if reader.showTafsir}
          <div class="divider"></div>
          <div class="section">
            <div class="section-label">
              ТАФСИР · АС-СААДИ{#if tafsirEntry?.groupedTo}{' '}· аяты {reader.activeAyah.a}–{tafsirEntry.groupedTo}{/if}
            </div>
            {#if loading && !tafsirEntry}
              <p class="body-text muted">Загрузка тафсира…</p>
            {:else if tafsirEntry}
              <div class="tafsir-text">{tafsirEntry.text}</div>
            {:else}
              <p class="body-text muted">Тафсир для этого аята не найден</p>
            {/if}
          </div>
        {/if}
        </div>
      </div>

      <!-- Fixed bottom footer -->
      <footer class="panel-foot">
        <button
          type="button"
          class="arrow-btn"
          onclick={() => onStepAyah(1)}
          use:tooltip={{ text: 'Следующий аят', shortcut: '←', side: 'top' }}
          aria-label="Следующий аят"
        >
          <Icon name="chevron-left" size={18} />
        </button>

        <span class="meta-page">Стр. {reader.activeAyah.page}</span>

        <button
          type="button"
          class="arrow-btn"
          onclick={() => onStepAyah(-1)}
          use:tooltip={{ text: 'Предыдущий аят', shortcut: '→', side: 'top' }}
          aria-label="Предыдущий аят"
        >
          <Icon name="chevron-right" size={18} />
        </button>
      </footer>
    </div>
  </div>
{/if}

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
    will-change: opacity;
    backface-visibility: hidden;
  }

  .panel {
    width: min(650px, 100%);
    max-height: min(84vh, 740px);
    background: var(--surface-elevated);
    border: 1px solid var(--edge);
    border-radius: var(--r-panel);
    box-shadow: 0 20px 56px rgba(0, 0, 0, 0.22);
    display: flex;
    flex-direction: column;
    overflow: hidden;
    will-change: transform, opacity;
    backface-visibility: hidden;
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

  .icon-btn.fav-active {
    color: var(--accent);
  }

  .panel-body {
    flex: 1 1 auto;
    min-height: 0;
    overflow-y: auto;
    overflow-x: hidden;
    padding: 20px 26px 22px;
  }

  .ayah-slide-track {
    will-change: transform, opacity;
    backface-visibility: hidden;
  }

  /* Official KFGQPC QPC V4 COLRv1 Tajweed — zero inline spans, zero Arabic shaping bugs! */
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

  /* Native-style mobile bottom sheet (<= 720px) */
  @media (max-width: 720px) {
    .scrim {
      align-items: flex-end;
      padding: 0;
    }

    .panel {
      width: 100%;
      max-height: 82dvh;
      border-radius: 20px 20px 0 0;
      border-left: none;
      border-right: none;
      border-bottom: none;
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

    .panel-body {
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
