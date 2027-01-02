<script lang="ts">
  import { audioPlayer } from '../lib/audio.svelte';
  import {
    getCachedPageOverlay,
    loadPageOverlay,
    toArabicIndic,
    type MushafPageOverlay,
  } from '../lib/data';
  import { reader } from '../lib/state.svelte';
  import { preloadTajweedFont } from '../lib/tajweed-font';
  import type { PageVerse, Surah } from '../lib/types';

  interface Props {
    pageNumber: number;
    verses: PageVerse[];
    nextPageFirstVerse?: PageVerse | null;
    allPages?: PageVerse[][];
    surahs: Surah[];
    side: 'right' | 'left' | 'single';
  }

  let { pageNumber, verses, surahs, side }: Props = $props();

  const OPENING_VIEWBOX = '-23.77 -90.14 286.53 407.55';
  const STANDARD_VIEWBOX = '0 0 345 550';

  let canvasEl = $state<HTMLCanvasElement | null>(null);

  const isOpeningPage = $derived(pageNumber === 1 || pageNumber === 2);

  // Resolve current theme ink color reactively whenever theme or DMS/Material You palette changes
  const inkColor = $derived.by(() => {
    const _theme = reader.resolvedTheme;
    const _dms = reader.dmsTheme;
    const _useDms = reader.useDmsColors;
    if (typeof document === 'undefined') return '#1b1a17';
    return (
      getComputedStyle(document.documentElement).getPropertyValue('--mushaf-ink').trim() ||
      (_theme === 'dark' ? '#e8e4dc' : '#1b1a17')
    );
  });

  // Tight 6-page pre-decoded WebP LRU cache (~46 MiB max RGBA instead of ~140 MiB!)
  // with explicit src="" eviction so WebKitGTK frees unused GPU/RGBA backing buffers immediately.
  const MAX_DECODED_WEBP = 6;
  const decodedWebpCache = new Map<number, HTMLImageElement>();
  const inflightWebp = new Map<number, Promise<HTMLImageElement | null>>();
  let lastWarmedPage = 1;
  let warmDir: 1 | -1 = 1;

  function ensureWebpDecoded(p: number): Promise<HTMLImageElement | null> {
    if (p < 1 || p > 604 || typeof Image === 'undefined') return Promise.resolve(null);
    const hit = decodedWebpCache.get(p);
    if (hit) {
      decodedWebpCache.delete(p);
      decodedWebpCache.set(p, hit);
      return Promise.resolve(hit);
    }
    const existing = inflightWebp.get(p);
    if (existing) return existing;

    const img = new Image();
    img.decoding = 'async';
    img.src = `/mushaf-webp/${String(p).padStart(3, '0')}.webp`;
    const prom = (
      typeof img.decode === 'function'
        ? img.decode().then(() => img).catch(() => null)
        : new Promise<HTMLImageElement | null>((resolve) => {
            img.onload = () => resolve(img);
            img.onerror = () => resolve(null);
          })
    ).then((loaded) => {
      inflightWebp.delete(p);
      if (loaded) {
        decodedWebpCache.set(p, loaded);
        while (decodedWebpCache.size > MAX_DECODED_WEBP) {
          const oldest = decodedWebpCache.keys().next().value;
          if (oldest === undefined) break;
          const oldImg = decodedWebpCache.get(oldest);
          decodedWebpCache.delete(oldest);
          if (oldImg) oldImg.src = '';
        }
      }
      return loaded;
    });

    inflightWebp.set(p, prom);
    return prom;
  }

  function blitTintedWebp(img: HTMLImageElement, color: string) {
    const canvas = canvasEl;
    if (!canvas || !img.naturalWidth || !img.naturalHeight) return;
    if (canvas.width !== img.naturalWidth || canvas.height !== img.naturalHeight) {
      canvas.width = img.naturalWidth;
      canvas.height = img.naturalHeight;
    }
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    ctx.globalCompositeOperation = 'copy';
    ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
    ctx.globalCompositeOperation = 'source-in';
    ctx.fillStyle = color;
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.globalCompositeOperation = 'source-over';
  }

  // Keep the previously decoded page in the single <canvas> until the new WebP is decoded,
  // then atomically blit + tint in one frame -> physically impossible to flash white!
  let committedPage = $state(pageNumber);

  $effect(() => {
    const p = pageNumber;
    const color = inkColor;
    const _canvas = canvasEl;
    if (!_canvas) return;

    if (p !== lastWarmedPage) {
      warmDir = p > lastWarmedPage ? 1 : -1;
      lastWarmedPage = p;
    }

    let cancelled = false;
    const cached = decodedWebpCache.get(p);
    if (cached) {
      committedPage = p;
      blitTintedWebp(cached, color);
    } else {
      ensureWebpDecoded(p).then((img) => {
        if (!cancelled && img) {
          committedPage = p;
          blitTintedWebp(img, color);
        }
      });
    }

    // Pre-decode +2 ahead in travel direction and -1 behind (keeps WebP RAM < 46 MiB!)
    void ensureWebpDecoded(p + warmDir);
    void ensureWebpDecoded(p + warmDir * 2);
    void ensureWebpDecoded(p - warmDir);

    // Pre-warm QCF4 Tajweed font after 350ms idle for instant AyahPanel open
    const timer = setTimeout(() => {
      preloadTajweedFont(p);
    }, 350);
    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  });

  const shownIsOpening = $derived(committedPage === 1 || committedPage === 2);
  const viewBox = $derived(shownIsOpening ? OPENING_VIEWBOX : STANDARD_VIEWBOX);

  // Lazy per-Juz overlay (~60KB per Juz instead of monolithic 2.1MB JSON on startup!)
  let loadedOverlay = $state<{ page: number; data: MushafPageOverlay | null }>({ page: 0, data: null });

  $effect(() => {
    const p = committedPage;
    const hit = getCachedPageOverlay(p);
    if (hit) {
      loadedOverlay = { page: p, data: hit };
      return;
    }
    let cancelled = false;
    loadPageOverlay(p).then((data) => {
      if (!cancelled) loadedOverlay = { page: p, data };
    });
    return () => {
      cancelled = true;
    };
  });

  const overlay = $derived(
    getCachedPageOverlay(committedPage) ?? (loadedOverlay.page === committedPage ? loadedOverlay.data : null)
  );

  const pageSurahs = $derived(() => {
    const seen = new Set<number>();
    const list: Surah[] = [];
    for (const v of verses) {
      if (!seen.has(v.s)) {
        seen.add(v.s);
        const surah = surahs[v.s - 1];
        if (surah) list.push(surah);
      }
    }
    return list;
  });

  const primaryJuz = $derived(verses[0]?.j ?? 1);

  const verseTextMap = $derived(() => {
    const map = new Map<string, string>();
    for (const v of verses) {
      map.set(`${v.s}:${v.a}`, v.t);
    }
    return map;
  });

  const activeAyahKey = $derived(
    reader.activeAyah ? `${reader.activeAyah.s}:${reader.activeAyah.a}` : null
  );
  const playingAyahKey = $derived(audioPlayer.currentKey);

  function findPolygon(target: EventTarget | null): SVGPathElement | null {
    if (!(target instanceof Element)) return null;
    return target.closest('path.ayahPolygon');
  }

  function onPointerMove(e: PointerEvent) {
    const poly = findPolygon(e.target);
    if (!poly) {
      if (reader.hoveredAyahKey) reader.hoveredAyahKey = null;
      return;
    }
    const s = poly.getAttribute('data-s');
    const a = poly.getAttribute('data-a');
    if (s && a) {
      const key = `${s}:${a}`;
      if (reader.hoveredAyahKey !== key) {
        reader.hoveredAyahKey = key;
        preloadTajweedFont(pageNumber);
      }
    }
  }

  function onPointerLeave() {
    reader.hoveredAyahKey = null;
  }

  function onClick(e: MouseEvent) {
    const poly = findPolygon(e.target);
    if (!poly) return;
    const s = Number(poly.getAttribute('data-s'));
    const a = Number(poly.getAttribute('data-a'));
    if (!s || !a) return;
    const text = verseTextMap().get(`${s}:${a}`) ?? '';
    reader.openAyah({ s, a, text, page: pageNumber });
  }
</script>

<article
  class="mushaf-page"
  class:opening={isOpeningPage}
  class:side-right={side === 'right'}
  class:side-left={side === 'left'}
  class:side-single={side === 'single'}
  aria-label={`Страница ${pageNumber}`}
>
  {#if side === 'left' || side === 'right'}
    <div
      class="gutter-shade"
      class:gutter-right={side === 'left'}
      class:gutter-left={side === 'right'}
      aria-hidden="true"
    ></div>
  {/if}

  <div class="page-column" class:opening-column={isOpeningPage}>
    {#if !isOpeningPage}
      {@const surahList = pageSurahs()}
      <header class="running-head" dir="rtl" aria-hidden="true">
        <span class="head-juz">الجزء {toArabicIndic(primaryJuz)}</span>
        <span class="head-surahs">
          {#each surahList as s, idx (s.id)}
            {#if idx > 0}<span class="head-sep">·</span>{/if}
            <span class="head-surah-item">
              {surahList.length === 1 ? `سُورَةُ ${s.nameAr}` : s.nameAr}
              <span class="head-surah-num">{toArabicIndic(s.id)}</span>
            </span>
          {/each}
        </span>
      </header>
    {/if}

    <!-- svelte-ignore a11y_click_events_have_key_events a11y_no_static_element_interactions -->
    <div
      class="svg-host"
      class:opening-host={isOpeningPage}
      onpointermove={onPointerMove}
      onpointerleave={onPointerLeave}
      onclick={onClick}
    >
      <div class="page-stage" class:opening-stage={shownIsOpening}>
        {#if shownIsOpening}
          <div
            class="opening-frame-mask"
            style="--frame-url: url('/mushaf-svg/opening-frame-1.webp')"
            aria-hidden="true"
          ></div>
        {:else if overlay && overlay[0].length > 0}
          {#each overlay[0] as y, idx (idx)}
            <div
              class="surah-banner-mask"
              style={`top:${((y / 550) * 100).toFixed(3)}%;height:${((34 / 550) * 100).toFixed(3)}%;--banner-url:url('/mushaf-svg/surah-header.webp')`}
              aria-hidden="true"
            ></div>
          {/each}
        {/if}

        <!-- Layer 1: Exact 1:1 liquid-rounded ayah highlight pills behind ink -->
        {#if overlay}
          <svg
            class="overlay-svg overlay-hl"
            viewBox={viewBox}
            preserveAspectRatio="xMidYMid meet"
            aria-hidden="true"
          >
            {#each overlay[1] as [s, a, d], idx (`hl-${s}-${a}-${idx}`)}
              {@const key = `${s}:${a}`}
              <path
                class="ayah-hl-path"
                class:is-hovered={reader.hoveredAyahKey === key}
                class:is-selected={reader.selectedAyahKey === key}
                class:is-active={activeAyahKey === key || playingAyahKey === key}
                {d}
              />
            {/each}
          </svg>
        {/if}

        <!-- Layer 2: Single atomic <canvas> blitting pre-decoded 1:1 WebP tinted to --mushaf-ink (0ms swap, zero white flash) -->
        <canvas bind:this={canvasEl} class="page-ink-canvas" aria-hidden="true"></canvas>

        <!-- Layer 3: Exact 1:1 clickable ayah hit-polygons on top -->
        {#if overlay}
          <svg
            class="overlay-svg overlay-hit"
            viewBox={viewBox}
            preserveAspectRatio="xMidYMid meet"
          >
            {#each overlay[2] as [s, a, d], idx (`hit-${s}-${a}-${idx}`)}
              <path class="ayahPolygon" data-s={s} data-a={a} {d} />
            {/each}
          </svg>
        {/if}
      </div>
    </div>
  </div>

  <footer class="page-folio" aria-hidden="true">
    <span>{toArabicIndic(pageNumber)}</span>
  </footer>
</article>

<style>
  .mushaf-page {
    position: relative;
    width: 100%;
    height: 100%;
    background: var(--mushaf-paper);
    color: var(--mushaf-ink);
    display: flex;
    flex-direction: column;
    overflow: hidden;
    padding: 2.2% 4.2% 1.8%;
    contain: layout style;
    user-select: none;
    -webkit-user-select: none;
  }

  .mushaf-page.side-single {
    border-radius: 8px;
    border: 1px solid var(--edge-subtle);
    box-shadow: var(--mushaf-shadow);
  }

  .mushaf-page.side-left {
    border-radius: 8px 0 0 8px;
    border: 1px solid var(--edge-subtle);
    border-right: 1px solid color-mix(in srgb, var(--edge) 65%, var(--mushaf-ink) 12%);
    padding-right: 5%;
    padding-left: 4%;
  }

  .mushaf-page.side-right {
    border-radius: 0 8px 8px 0;
    border: 1px solid var(--edge-subtle);
    border-left: none;
    padding-left: 5%;
    padding-right: 4%;
  }

  .gutter-shade {
    position: absolute;
    top: 0;
    bottom: 0;
    width: 34px;
    pointer-events: none;
    z-index: 4;
  }

  .gutter-shade.gutter-right {
    right: 0;
    background: linear-gradient(
      90deg,
      transparent 0%,
      rgba(27, 26, 23, 0.025) 45%,
      rgba(27, 26, 23, 0.09) 85%,
      rgba(27, 26, 23, 0.16) 100%
    );
  }

  .gutter-shade.gutter-left {
    left: 0;
    background: linear-gradient(
      270deg,
      transparent 0%,
      rgba(27, 26, 23, 0.025) 45%,
      rgba(27, 26, 23, 0.09) 85%,
      rgba(27, 26, 23, 0.16) 100%
    );
  }

  :global(:root[data-theme='dark']) .gutter-shade.gutter-right {
    background: linear-gradient(
      90deg,
      transparent 0%,
      rgba(0, 0, 0, 0.08) 45%,
      rgba(0, 0, 0, 0.28) 85%,
      rgba(0, 0, 0, 0.45) 100%
    );
  }

  :global(:root[data-theme='dark']) .gutter-shade.gutter-left {
    background: linear-gradient(
      270deg,
      transparent 0%,
      rgba(0, 0, 0, 0.08) 45%,
      rgba(0, 0, 0, 0.28) 85%,
      rgba(0, 0, 0, 0.45) 100%
    );
  }

  .page-column {
    flex: 1 1 auto;
    min-height: 0;
    height: 100%;
    max-width: 100%;
    aspect-ratio: 345 / 572;
    margin: 0 auto;
    display: flex;
    flex-direction: column;
    align-items: stretch;
  }

  .page-column.opening-column {
    width: 100%;
    aspect-ratio: auto;
  }

  .running-head {
    flex: 0 0 auto;
    min-height: calc(22px * var(--page-zoom, 1));
    width: 100%;
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: calc(8px * var(--page-zoom, 1));
    padding: 0 0 calc(4px * var(--page-zoom, 1));
    font-family: var(--font-ar);
    font-size: calc(13.5px * var(--page-zoom, 1));
    color: var(--text-2);
    opacity: 0.88;
    line-height: 1.1;
  }

  .head-juz {
    flex: 0 0 auto;
  }

  .head-surahs {
    display: inline-flex;
    align-items: center;
    justify-content: flex-end;
    flex-wrap: nowrap;
    gap: 5px;
    min-width: 0;
    overflow: hidden;
    white-space: nowrap;
  }

  .head-surah-item {
    display: inline-flex;
    align-items: baseline;
    gap: 3px;
  }

  .head-surah-num {
    font-size: 0.86em;
    opacity: 0.72;
  }

  .head-sep {
    opacity: 0.45;
  }

  .svg-host {
    position: relative;
    flex: 1 1 auto;
    min-height: 0;
    width: 100%;
    display: flex;
    align-items: center;
    justify-content: center;
    padding: 0.5% 0;
  }

  .svg-host.opening-host {
    padding: 0;
  }

  .page-stage {
    position: relative;
    height: 100%;
    max-width: 100%;
    aspect-ratio: 345 / 550;
  }

  .page-stage.opening-stage {
    aspect-ratio: 286.53 / 407.55;
  }

  .opening-frame-mask {
    position: absolute;
    inset: 0;
    z-index: 0;
    pointer-events: none;
    background: color-mix(in srgb, var(--accent) 52%, var(--mushaf-ink) 48%);
    opacity: 0.56;
    -webkit-mask-image: var(--frame-url);
    mask-image: var(--frame-url);
    -webkit-mask-size: contain;
    mask-size: contain;
    -webkit-mask-repeat: no-repeat;
    mask-repeat: no-repeat;
    -webkit-mask-position: center;
    mask-position: center;
  }

  .surah-banner-mask {
    position: absolute;
    left: 0.58%;
    right: 0.58%;
    z-index: 0;
    pointer-events: none;
    background: var(--accent);
    opacity: 0.56;
    -webkit-mask-image: var(--banner-url);
    mask-image: var(--banner-url);
    -webkit-mask-size: 100% 100%;
    mask-size: 100% 100%;
    -webkit-mask-repeat: no-repeat;
    mask-repeat: no-repeat;
    -webkit-mask-position: center;
    mask-position: center;
  }

  .page-ink-canvas {
    position: absolute;
    inset: 0;
    z-index: 2;
    width: 100%;
    height: 100%;
    object-fit: contain;
    display: block;
    pointer-events: none;
  }

  .overlay-svg {
    position: absolute;
    inset: 0;
    width: 100%;
    height: 100%;
    display: block;
  }

  .overlay-hl {
    z-index: 1;
    pointer-events: none;
  }

  .overlay-hit {
    z-index: 3;
    pointer-events: all;
  }

  .overlay-hit :global(path.ayahPolygon) {
    cursor: pointer;
    fill: transparent;
    fill-opacity: 0;
    stroke: none;
    pointer-events: all;
  }

  .ayah-hl-path {
    fill: var(--accent);
    fill-opacity: 0;
    pointer-events: none;
    /* Soft lingering trail when leaving an ayah (<= 200ms) */
    transition: fill-opacity 190ms var(--ease-out) 35ms;
  }

  .ayah-hl-path.is-hovered {
    fill-opacity: 0.11;
    transition: fill-opacity 130ms var(--ease-out) 0ms;
  }

  .ayah-hl-path.is-selected {
    fill-opacity: 0.17;
    transition: fill-opacity 130ms var(--ease-out) 0ms;
  }

  .ayah-hl-path.is-active {
    fill-opacity: 0.22;
    transition: fill-opacity 150ms var(--ease-out) 0ms;
  }

  .page-folio {
    flex: 0 0 auto;
    display: flex;
    align-items: center;
    justify-content: center;
    padding-top: calc(4px * var(--page-zoom, 1));
    font-family: var(--font-ar);
    font-size: calc(13.5px * var(--page-zoom, 1));
    color: var(--text-2);
    opacity: 0.75;
    line-height: 1;
  }

  @media (max-width: 720px) {
    .mushaf-page {
      padding: 1.2% 1% 1%;
    }

    .mushaf-page.side-single {
      border: none;
      border-radius: 0;
      box-shadow: none;
    }

    .running-head {
      padding: 0 0 4px;
      min-height: 24px;
    }

    .svg-host {
      padding: 0.4% 0;
    }

    .page-folio {
      padding-top: 4px;
    }
  }
</style>
