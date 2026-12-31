<script lang="ts">
  import { tick } from 'svelte';
  import { toArabicIndic } from '../lib/data';
  import {
    getCachedPageSvg,
    getCachedSurahHeaderInner,
    loadPageSvg,
    loadSurahHeaderInner,
    preloadNeighborSvgs,
  } from '../lib/mushaf-svg';
  import { reader } from '../lib/state.svelte';
  import type { PageVerse, Surah } from '../lib/types';

  interface Props {
    pageNumber: number;
    verses: PageVerse[];
    nextPageFirstVerse?: PageVerse | null;
    surahs: Surah[];
    side: 'right' | 'left' | 'single';
  }

  let { pageNumber, verses, nextPageFirstVerse = null, surahs, side }: Props = $props();

  let svgMarkup = $state<string>('');
  let surahHeaderInner = $state<string>(getCachedSurahHeaderInner() ?? '');
  let hostEl = $state<HTMLDivElement | null>(null);

  const isOpeningPage = $derived(pageNumber === 1 || pageNumber === 2);

  $effect(() => {
    if (!surahHeaderInner) {
      loadSurahHeaderInner()
        .then((inner) => {
          if (inner) surahHeaderInner = inner;
        })
        .catch(() => {});
    }
  });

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

  $effect(() => {
    const p = pageNumber;
    const cached = getCachedPageSvg(p);
    if (cached !== null) {
      svgMarkup = cached;
    } else {
      loadPageSvg(p)
        .then((markup) => {
          if (pageNumber === p) svgMarkup = markup;
        })
        .catch(() => {});
    }
    preloadNeighborSvgs(p);
  });

  /**
   * 1:1 1441H King Fahd Medina Mushaf Surah Header ornament (official KFGQPC arabesque linework,
   * matching pages 1–2 identically). Uses a single <defs> definition per page + <use> stamps.
   */
  function buildSurahHeadersSvg(bannerYs: number[], page: number, inner: string): string {
    if (bannerYs.length === 0 || !inner) return '';
    const sx = (341 / 894.8045).toFixed(5);
    const sy = (34 / 100).toFixed(5);
    const id = `mushaf-surah-hdr-${page}`;
    const uses = bannerYs
      .map(
        (y) =>
          `<use href="#${id}" transform="translate(2 ${(y - 1.5).toFixed(2)}) scale(${sx} ${sy})" class="surah-hdr-ornament"/>`
      )
      .join('');
    return `<defs><g id="${id}">${inner}</g></defs><g class="mushaf-surah-cartouche" aria-hidden="true">${uses}</g>`;
  }

  /**
   * Identical, symmetric viewBox alignment for BOTH pages 1 & 2 (Al-Fatiha & Al-Baqarah)
   * onto the symmetric closed-border KFGQPC 1441H opening frame (/mushaf-svg/opening-frame-1.svg),
   * keeping single-page and spread views 100% symmetric and calligraphy full-size.
   */
  const OPENING_VIEWBOX = '-23.77 -90.14 286.53 407.55';

  /**
   * Rounds every corner (both convex outer corners AND concave inner step corners)
   * of each subpath (M ... Z) independently so:
   * - Connected multi-line ayahs form ONE fluid shape with smooth rounded outer & inner step fillets.
   * - Disjoint multi-line ayahs (multiple M...Z subpaths, e.g. 107:4) stay cleanly separated with zero diagonals.
   */
  function roundSingleSubpath(sub: string, radius = 7): string {
    const rawPts: [number, number][] = [];
    const coordRe = /[ML]\s*([-0-9.]+)\s+([-0-9.]+)/g;
    let cm: RegExpExecArray | null;
    while ((cm = coordRe.exec(sub)) !== null) {
      const x = Number(cm[1]);
      const y = Number(cm[2]);
      const prev = rawPts[rawPts.length - 1];
      if (!prev || Math.hypot(x - prev[0], y - prev[1]) > 0.8) {
        rawPts.push([x, y]);
      }
    }
    if (rawPts.length > 1) {
      const first = rawPts[0];
      const last = rawPts[rawPts.length - 1];
      if (Math.hypot(first[0] - last[0], first[1] - last[1]) <= 0.8) {
        rawPts.pop();
      }
    }
    if (rawPts.length < 3) return '';

    // Remove nearly-collinear redundant vertices so fillets stay silky and never pinch
    const pts: [number, number][] = [];
    const nRaw = rawPts.length;
    for (let i = 0; i < nRaw; i++) {
      const p0 = rawPts[(i - 1 + nRaw) % nRaw];
      const p1 = rawPts[i];
      const p2 = rawPts[(i + 1) % nRaw];
      const v1x = p1[0] - p0[0];
      const v1y = p1[1] - p0[1];
      const v2x = p2[0] - p1[0];
      const v2y = p2[1] - p1[1];
      const l1 = Math.hypot(v1x, v1y);
      const l2 = Math.hypot(v2x, v2y);
      if (l1 < 0.5 || l2 < 0.5) continue;
      const cross = Math.abs(v1x * v2y - v1y * v2x) / (l1 * l2);
      if (cross > 0.05) pts.push(p1);
    }
    if (pts.length < 3) return '';

    const n = pts.length;
    const segs: string[] = [];
    for (let i = 0; i < n; i++) {
      const prev = pts[(i - 1 + n) % n];
      const cur = pts[i];
      const next = pts[(i + 1) % n];
      const d1 = Math.hypot(cur[0] - prev[0], cur[1] - prev[1]);
      const d2 = Math.hypot(next[0] - cur[0], next[1] - cur[1]);
      const r = Math.min(radius, d1 * 0.42, d2 * 0.42);
      const ax = cur[0] - ((cur[0] - prev[0]) * r) / d1;
      const ay = cur[1] - ((cur[1] - prev[1]) * r) / d1;
      const bx = cur[0] + ((next[0] - cur[0]) * r) / d2;
      const by = cur[1] + ((next[1] - cur[1]) * r) / d2;
      if (i === 0) {
        segs.push(`M ${ax.toFixed(2)} ${ay.toFixed(2)}`);
      } else {
        segs.push(`L ${ax.toFixed(2)} ${ay.toFixed(2)}`);
      }
      segs.push(`Q ${cur[0].toFixed(2)} ${cur[1].toFixed(2)} ${bx.toFixed(2)} ${by.toFixed(2)}`);
    }
    segs.push('Z');
    return segs.join(' ');
  }

  function roundPolygonPath(d: string, surah: number, ayah: number, radius = 7): string {
    const subpaths = d
      .split(/[Zz]/)
      .map((s) => s.trim())
      .filter((s) => s.length > 0);

    // Check if all subpaths are simple 4-corner row rectangles (true for 99%+ of pages 3..604)
    interface RowRect {
      x0: number;
      y0: number;
      x1: number;
      y1: number;
    }
    const rects: RowRect[] = [];
    let allSimpleRects = subpaths.length > 1;

    if (allSimpleRects) {
      for (const sub of subpaths) {
        const pts: [number, number][] = [];
        const re = /[ML]\s*([-0-9.]+)\s+([-0-9.]+)/g;
        let cm: RegExpExecArray | null;
        while ((cm = re.exec(sub)) !== null) {
          pts.push([Number(cm[1]), Number(cm[2])]);
        }
        if (pts.length < 4 || pts.length > 5) {
          allSimpleRects = false;
          break;
        }
        const xs = pts.map((p) => p[0]);
        const ys = pts.map((p) => p[1]);
        rects.push({
          x0: Math.min(...xs),
          y0: Math.min(...ys),
          x1: Math.max(...xs),
          y1: Math.max(...ys),
        });
      }
    }

    let finalSubpaths: string[] = [];

    if (allSimpleRects && rects.length > 1) {
      rects.sort((a, b) => a.y0 - b.y0);
      // Group vertically-adjacent AND horizontally-overlapping rects into connected chains
      const chains: RowRect[][] = [];
      for (const r of rects) {
        const lastChain = chains[chains.length - 1];
        const prev = lastChain?.[lastChain.length - 1];
        const touchesY = prev ? Math.abs(r.y0 - prev.y1) <= 6 : false;
        const overlapX = prev ? Math.min(r.x1, prev.x1) - Math.max(r.x0, prev.x0) : 0;
        if (lastChain && touchesY && overlapX > 10) {
          lastChain.push(r);
        } else {
          chains.push([r]);
        }
      }

      for (const chain of chains) {
        if (chain.length === 1) {
          const r = chain[0];
          const rectD = `M ${r.x0} ${r.y0} L ${r.x1} ${r.y0} L ${r.x1} ${r.y1} L ${r.x0} ${r.y1}`;
          const out = roundSingleSubpath(rectD, radius);
          if (out) finalSubpaths.push(out);
        } else {
          // Trace clockwise outer perimeter of the connected multi-row union
          const perim: [number, number][] = [];
          perim.push([chain[0].x0, chain[0].y0]);
          perim.push([chain[0].x1, chain[0].y0]);
          for (let i = 0; i < chain.length - 1; i++) {
            const yJoin = (chain[i].y1 + chain[i + 1].y0) / 2;
            perim.push([chain[i].x1, yJoin]);
            perim.push([chain[i + 1].x1, yJoin]);
          }
          const last = chain[chain.length - 1];
          perim.push([last.x1, last.y1]);
          perim.push([last.x0, last.y1]);
          for (let i = chain.length - 1; i > 0; i--) {
            const yJoin = (chain[i - 1].y1 + chain[i].y0) / 2;
            perim.push([chain[i].x0, yJoin]);
            perim.push([chain[i - 1].x0, yJoin]);
          }
          const unionD =
            'M ' + perim.map((p) => `${p[0].toFixed(2)} ${p[1].toFixed(2)}`).join(' L ');
          const out = roundSingleSubpath(unionD, radius);
          if (out) finalSubpaths.push(out);
        }
      }
    } else {
      finalSubpaths = subpaths
        .map((sub) => roundSingleSubpath(sub, radius))
        .filter((s) => s.length > 0);
    }

    if (finalSubpaths.length === 0) return '';
    return `<g class="ayah-hl" surah="${surah}" ayah="${ayah}" aria-hidden="true"><path d="${finalSubpaths.join(' ')}"/></g>`;
  }

  function enhancePageSvg(
    raw: string,
    page: number,
    nextFirst: PageVerse | null,
    hdrInner: string
  ): string {
    if (!raw) return raw;

    const bannerYs: number[] = [];
    const pillGroups: string[] = [];
    let maxBottom = 0;

    const polyRe =
      /<path\b[^>]*class="ayahPolygon"[^>]*ayah="(\d+)"[^>]*surah="(\d+)"[^>]*d="([^"]+)"/g;
    let m: RegExpExecArray | null;
    while ((m = polyRe.exec(raw)) !== null) {
      const a = Number(m[1]);
      const s = Number(m[2]);
      const d = m[3];

      const pills = roundPolygonPath(d, s, a, 7);
      if (pills) pillGroups.push(pills);

      if (page > 2) {
        let minY = Infinity;
        let maxY = -Infinity;
        const coordRe = /[ML]\s*[-0-9.]+\s+([-0-9.]+)/g;
        let cm: RegExpExecArray | null;
        while ((cm = coordRe.exec(d)) !== null) {
          const yv = Number(cm[1]);
          if (yv < minY) minY = yv;
          if (yv > maxY) maxY = yv;
        }
        if (maxY > maxBottom) maxBottom = maxY;
        if (a === 1 && s > 1 && Number.isFinite(minY)) {
          if (s === 9) {
            if (minY >= 28) bannerYs.push(Math.max(1, minY - 31.5));
          } else {
            if (minY >= 60) bannerYs.push(Math.max(1, minY - 65.5));
          }
        }
      }
    }

    if (page > 2 && nextFirst && nextFirst.a === 1 && nextFirst.s !== 9 && maxBottom <= 516) {
      bannerYs.push(516);
    }

    const banners = page <= 2 ? '' : buildSurahHeadersSvg(bannerYs, page, hdrInner);
    const highlights = pillGroups.length > 0 ? `<g class="ayah-hl-layer">${pillGroups.join('')}</g>` : '';
    const prefix = `${banners}${highlights}`;
    let out = raw;
    if (page <= 2) {
      out = out.replace(/viewBox="[^"]*"/i, `viewBox="${OPENING_VIEWBOX}"`);
    }
    if (!prefix) return out;
    // Insert banners AND rounded highlight pills BEFORE calligraphy so ink stays 100% crisp on top!
    return out.replace(/(<svg\b[^>]*>)/i, `$1${prefix}`);
  }

  const renderedSvg = $derived(
    enhancePageSvg(svgMarkup, pageNumber, nextPageFirstVerse, surahHeaderInner)
  );

  $effect(() => {
    const host = hostEl;
    const _markup = renderedSvg;
    const hovered = reader.hoveredAyahKey;
    const selected = reader.selectedAyahKey;
    const active = reader.activeAyah ? `${reader.activeAyah.s}:${reader.activeAyah.a}` : null;
    const favs = [...reader.favorites];

    if (!host || !_markup) return;

    const applyClasses = () => {
      const groups = host.querySelectorAll<SVGGElement>('g.ayah-hl');
      for (const g of groups) {
        const s = g.getAttribute('surah');
        const a = g.getAttribute('ayah');
        if (!s || !a) continue;
        const key = `${s}:${a}`;
        g.classList.toggle('is-hovered', hovered === key);
        g.classList.toggle('is-selected', selected === key);
        g.classList.toggle('is-active', active === key);
        g.classList.toggle('is-fav', favs.includes(key));
      }
    };

    applyClasses();
    let cancelled = false;
    tick().then(() => {
      if (!cancelled) applyClasses();
    });
    return () => {
      cancelled = true;
    };
  });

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
    const s = poly.getAttribute('surah');
    const a = poly.getAttribute('ayah');
    if (s && a) {
      const key = `${s}:${a}`;
      if (reader.hoveredAyahKey !== key) reader.hoveredAyahKey = key;
    }
  }

  function onPointerLeave() {
    reader.hoveredAyahKey = null;
  }

  function onClick(e: MouseEvent) {
    const poly = findPolygon(e.target);
    if (!poly) return;
    const s = Number(poly.getAttribute('surah'));
    const a = Number(poly.getAttribute('ayah'));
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
  <!-- Realistic soft book-gutter shadow on the inner binding side -->
  {#if side === 'left' || side === 'right'}
    <div class="gutter-shade" class:gutter-right={side === 'left'} class:gutter-left={side === 'right'} aria-hidden="true"></div>
  {/if}

  <!-- Top running header (Medina Mushaf: top-right = Juz, top-left = all surahs on page with numbers) -->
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

  <!-- Clean single-surface Mushaf SVG content (no stacked matryoshka borders) -->
  <!-- svelte-ignore a11y_click_events_have_key_events a11y_no_static_element_interactions -->
  <div
    bind:this={hostEl}
    class="svg-host"
    class:opening-host={isOpeningPage}
    onpointermove={onPointerMove}
    onpointerleave={onPointerLeave}
    onclick={onClick}
  >
    {#if isOpeningPage}
      <div
        class="opening-frame-mask"
        style="--frame-url: url('/mushaf-svg/opening-frame-1.svg?v=2')"
        aria-hidden="true"
      ></div>
    {/if}
    {@html renderedSvg}
  </div>

  <!-- Quiet Arabic page number -->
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
  }

  /* Sizes are 2x because the parent zoom-layer renders at 2x supersampled resolution (scale(zoom / 2)) */
  .mushaf-page.side-single {
    border-radius: 16px;
    border: 2px solid var(--edge-subtle);
    box-shadow: var(--mushaf-shadow);
  }

  .mushaf-page.side-left {
    border-radius: 16px 0 0 16px;
    border: 2px solid var(--edge-subtle);
    border-right: 2px solid color-mix(in srgb, var(--edge) 65%, var(--mushaf-ink) 12%);
    padding-right: 5%;
    padding-left: 4%;
  }

  .mushaf-page.side-right {
    border-radius: 0 16px 16px 0;
    border: 2px solid var(--edge-subtle);
    border-left: none;
    padding-left: 5%;
    padding-right: 4%;
  }

  /* Soft, realistic 3D book-binding crease (no harsh black stripe!) */
  .gutter-shade {
    position: absolute;
    top: 0;
    bottom: 0;
    width: 68px;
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

  .running-head {
    flex: 0 0 auto;
    min-height: 36px;
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 16px;
    padding: 0 12px 8px;
    font-family: var(--font-ar);
    font-size: 25px;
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
    padding: 1.2% 0;
  }

  .svg-host.opening-host {
    padding: 0;
  }

  /* Official KFGQPC 1441H Medina Mushaf opening frame (GPU alpha-masked for Light/Dark/DMS themes) */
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

  .svg-host :global(svg) {
    position: relative;
    z-index: 1;
    width: 100%;
    height: 100%;
    display: block;
    fill: var(--mushaf-ink);
    shape-rendering: geometricPrecision;
  }

  /* Override explicit fill="#231f20" inside KFGQPC SVG so Dark Mode & DMS ink is crisp and bright */
  .svg-host :global(svg #content path),
  .svg-host :global(svg #ayah_markers path) {
    fill: var(--mushaf-ink) !important;
  }

  /* Authentic 1441H Medina Mushaf Surah Header ornament (matches opening pages 1–2 identically) */
  .svg-host :global(.surah-hdr-ornament) {
    color: color-mix(in srgb, var(--accent) 52%, var(--mushaf-ink) 48%);
    opacity: 0.56;
  }

  /* Invisible hit-target polygons stay on top for smooth hover/click */
  .svg-host :global(path.ayahPolygon) {
    cursor: pointer;
    fill: transparent;
    fill-opacity: 0;
    stroke: none;
    pointer-events: all;
  }

  /* Fluid connected highlight shape with smooth rounded outer & inner step fillets (rendered BEHIND calligraphy) */
  .svg-host :global(g.ayah-hl path) {
    fill: var(--accent);
    fill-opacity: 0;
    pointer-events: none;
    transition: fill-opacity 140ms var(--ease-out);
  }

  .svg-host :global(g.ayah-hl.is-hovered path) {
    fill-opacity: 0.11;
  }

  .svg-host :global(g.ayah-hl.is-selected path) {
    fill-opacity: 0.17;
  }

  .svg-host :global(g.ayah-hl.is-active path) {
    fill-opacity: 0.22;
  }

  .svg-host :global(g.ayah-hl.is-fav:not(.is-hovered):not(.is-selected):not(.is-active) path) {
    fill-opacity: 0.07;
  }

  .page-folio {
    flex: 0 0 auto;
    display: flex;
    align-items: center;
    justify-content: center;
    padding-top: 8px;
    font-family: var(--font-ar);
    font-size: 25px;
    color: var(--text-2);
    opacity: 0.75;
    line-height: 1;
  }

  /* Full-bleed edge-to-edge Mushaf page on phones (maximal Arabic calligraphy width) */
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
      padding: 0 18px 4px;
      min-height: 28px;
    }

    .svg-host {
      padding: 0.4% 0;
    }

    .page-folio {
      padding-top: 4px;
    }
  }
</style>
