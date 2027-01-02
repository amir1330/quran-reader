<script lang="ts">
  import { tick } from 'svelte';
  import { loadRussianTranslation, loadSearchTafsirStems } from '../lib/data';
  import {
    buildQuranSearchIndexAsync,
    searchQuran,
    type QuranSearchIndex,
    type SearchResultItem,
  } from '../lib/search-index';
  import { reader } from '../lib/state.svelte';
  import type { MetaData, PageVerse } from '../lib/types';
  import Icon from './Icon.svelte';

  interface Props {
    meta: MetaData;
    pages: PageVerse[][];
  }

  let { meta, pages }: Props = $props();

  let query = $state('');
  let selectedIdx = $state(0);
  let searchIndex = $state<QuranSearchIndex | null>(null);
  let indexLoading = $state(false);
  let inputEl = $state<HTMLInputElement | null>(null);
  let listEl = $state<HTMLDivElement | null>(null);

  // Build search index strictly on demand (when Ctrl+K is first opened) to keep idle startup RAM minimal
  let indexStarted = false;
  function ensureIndex() {
    if (indexStarted) return;
    indexStarted = true;
    indexLoading = true;
    Promise.all([
      loadRussianTranslation().catch(() => null),
      loadSearchTafsirStems().catch(() => null),
    ]).then(([tr, tafsirStems]) => {
      buildQuranSearchIndexAsync(pages, tr, tafsirStems, (ready) => {
        searchIndex = ready;
        indexLoading = false;
      });
    });
  }

  $effect(() => {
    if (reader.paletteOpen) {
      query = '';
      selectedIdx = 0;
      ensureIndex();
      requestAnimationFrame(() => inputEl?.focus());
    }
  });

  const defaultQuickItems = $derived<SearchResultItem[]>([
    {
      id: 'quick-kursi',
      kind: 'ayah',
      title: 'Аят 2:255 — «Аль-Бакара»',
      subtitle: 'Аят аль-Курси · стр. 42',
      page: 42,
    },
    {
      id: 'quick-kahf',
      kind: 'surah',
      title: 'Сура «Аль-Кахф»',
      subtitle: '18 · Пещера · стр. 293',
      page: meta.surahs[17]?.pages[0] ?? 293,
    },
    {
      id: 'quick-yasin',
      kind: 'surah',
      title: 'Сура «Я Син»',
      subtitle: '36 · Йа Син · стр. 440',
      page: meta.surahs[35]?.pages[0] ?? 440,
    },
    {
      id: 'quick-mulk',
      kind: 'surah',
      title: 'Сура «Аль-Мульк»',
      subtitle: '67 · Власть · стр. 562',
      page: meta.surahs[66]?.pages[0] ?? 562,
    },
  ]);

  const items = $derived<SearchResultItem[]>(
    searchIndex ? searchQuran(query, meta, searchIndex) : query.trim() ? [] : defaultQuickItems
  );

  // Reset selection & scroll to top whenever query changes
  let lastQuery = '';
  $effect(() => {
    if (query !== lastQuery) {
      lastQuery = query;
      selectedIdx = 0;
      if (listEl) listEl.scrollTop = 0;
    }
  });

  $effect(() => {
    if (selectedIdx >= items.length) {
      selectedIdx = Math.max(0, items.length - 1);
    }
  });

  function scrollSelectedIntoView() {
    tick().then(() => {
      if (!listEl) return;
      const el = listEl.querySelector<HTMLElement>(`[data-idx="${selectedIdx}"]`);
      if (el) {
        el.scrollIntoView({ block: 'nearest' });
      }
    });
  }

  function choose(item: SearchResultItem) {
    reader.paletteOpen = false;
    reader.goToPage(item.page);
    if (item.ayah) {
      reader.openAyah({
        s: item.ayah.s,
        a: item.ayah.a,
        text: item.ayah.text,
        page: item.page,
      });
    }
  }

  function onKeydown(e: KeyboardEvent) {
    if (e.key === 'ArrowDown') {
      e.preventDefault();
      e.stopPropagation();
      if (items.length > 0) {
        selectedIdx = (selectedIdx + 1) % items.length;
        scrollSelectedIntoView();
      }
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      e.stopPropagation();
      if (items.length > 0) {
        selectedIdx = (selectedIdx - 1 + items.length) % items.length;
        scrollSelectedIntoView();
      }
    } else if (e.key === 'PageDown') {
      e.preventDefault();
      e.stopPropagation();
      if (items.length > 0) {
        selectedIdx = Math.min(items.length - 1, selectedIdx + 6);
        scrollSelectedIntoView();
      }
    } else if (e.key === 'PageUp') {
      e.preventDefault();
      e.stopPropagation();
      if (items.length > 0) {
        selectedIdx = Math.max(0, selectedIdx - 6);
        scrollSelectedIntoView();
      }
    } else if (e.key === 'Enter') {
      e.preventDefault();
      e.stopPropagation();
      const chosen = items[selectedIdx];
      if (chosen) choose(chosen);
    } else if (e.key === 'Escape') {
      e.preventDefault();
      e.stopPropagation();
      reader.paletteOpen = false;
    }
  }

  interface TextPart {
    text: string;
    match: boolean;
  }

  function splitHighlight(text: string, terms?: string[]): TextPart[] {
    if (!text || !terms || terms.length === 0) return [{ text, match: false }];
    const cleanTerms = Array.from(
      new Set(terms.map((t) => t.trim().toLowerCase().replace(/ё/g, 'е')).filter((t) => t.length >= 2))
    ).sort((a, b) => b.length - a.length);
    if (cleanTerms.length === 0) return [{ text, match: false }];

    const escaped = cleanTerms.map((t) => t.replace(/[.*+?^${}()|[\]\\]/g, '\\$&').replace(/е/g, '[её]'));
    const re = new RegExp(`(${escaped.join('|')})`, 'gi');
    const parts: TextPart[] = [];
    let last = 0;
    for (const m of text.matchAll(re)) {
      const idx = m.index ?? 0;
      if (idx > last) parts.push({ text: text.slice(last, idx), match: false });
      parts.push({ text: m[0], match: true });
      last = idx + m[0].length;
    }
    if (last < text.length) parts.push({ text: text.slice(last), match: false });
    return parts.length > 0 ? parts : [{ text, match: false }];
  }
</script>

<!-- svelte-ignore a11y_click_events_have_key_events a11y_no_static_element_interactions -->
<div
  class="scrim"
  class:open={reader.paletteOpen}
  onclick={() => (reader.paletteOpen = false)}
  aria-hidden={!reader.paletteOpen}
></div>

<div class="palette-clip" class:open={reader.paletteOpen}>
  <svg class="dock-fillet fillet-tl" width="11" height="11" viewBox="0 0 11 11" aria-hidden="true">
    <path d="M 11 0 L 0 0 A 10 10 0 0 1 10 10 L 11 10 Z" fill="var(--surface)" />
  </svg>
  <svg class="dock-fillet fillet-tr" width="11" height="11" viewBox="0 0 11 11" aria-hidden="true">
    <path d="M 0 0 L 11 0 A 10 10 0 0 0 1 10 L 0 10 Z" fill="var(--surface)" />
  </svg>

  <div
    class="palette"
    class:open={reader.paletteOpen}
    role="dialog"
    aria-modal="true"
    aria-label="Быстрый переход и поиск"
    aria-hidden={!reader.paletteOpen}
  >
    <div class="input-row">
      <span class="search-icon"><Icon name="search" size={16} /></span>
      <input
        bind:this={inputEl}
        type="text"
        class="palette-input"
        placeholder="Аят 2:255, сура, поиск по-русски, по-арабски или по смыслу..."
        bind:value={query}
        tabindex={reader.paletteOpen ? 0 : -1}
        onkeydown={onKeydown}
      />
      <kbd class="esc-hint">Esc</kbd>
      <button
        type="button"
        class="mobile-close-btn"
        tabindex={reader.paletteOpen ? 0 : -1}
        onclick={() => (reader.paletteOpen = false)}
        aria-label="Закрыть поиск"
      >
        <Icon name="close" size={18} />
      </button>
    </div>

    <div class="results-section">
      <div class="group-label">
        {#if query.trim()}
          РЕЗУЛЬТАТЫ{#if items.length > 0} · {items.length}{/if}
        {:else}
          ПЕРЕЙТИ
        {/if}
      </div>

      {#if items.length === 0}
        <div class="empty">По запросу «{query}» ничего не найдено</div>
      {:else}
        <div class="results-list" role="listbox" bind:this={listEl}>
          {#each items as item, idx (item.id)}
            <button
              type="button"
              role="option"
              data-idx={idx}
              aria-selected={idx === selectedIdx}
              tabindex={reader.paletteOpen ? 0 : -1}
              class="result-row"
              class:selected={idx === selectedIdx}
              onmouseenter={() => (selectedIdx = idx)}
              onclick={() => choose(item)}
            >
              <div class="result-text">
                <div class="result-head">
                  <span class="result-title">{item.title}</span>
                  {#if item.badge}
                    <span class="result-badge">{item.badge}</span>
                  {/if}
                </div>
                {#if item.arabicSnippet}
                  <div class="result-arabic" dir="rtl" lang="ar">{item.arabicSnippet}</div>
                {/if}
                {#if item.subtitle}
                  <div class="result-sub">
                    {#each splitHighlight(item.subtitle, item.highlightTerms) as part}
                      {#if part.match}
                        <mark class="hl">{part.text}</mark>
                      {:else}
                        {part.text}
                      {/if}
                    {/each}
                  </div>
                {/if}
              </div>
              {#if idx === selectedIdx}
                <span class="enter-hint" aria-hidden="true">↵</span>
              {/if}
            </button>
          {/each}
        </div>
      {/if}
    </div>
  </div>
</div>

<style>
  /* Desktop scrim matches .stage 1:1 so the outer shell frame stays 100% clean */
  .scrim {
    position: fixed;
    top: var(--topbar-h);
    left: 8px;
    right: 8px;
    bottom: 8px;
    border-radius: 10px;
    z-index: 88;
    background: var(--scrim);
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

  .palette-clip {
    position: fixed;
    top: var(--topbar-h);
    left: 50%;
    transform: translate3d(-50%, 0, 0);
    width: min(602px, calc(100vw - 26px));
    padding: 0 11px 16px;
    z-index: 89;
    overflow: hidden;
    pointer-events: none;
  }

  .palette {
    position: relative;
    width: 100%;
    background: var(--surface);
    border: none;
    border-radius: 0 0 14px 14px;
    transform: translate3d(0, calc(-100% - 18px), 0);
    pointer-events: none;
    transition: transform var(--dur-panel) var(--ease-out);
    will-change: transform;
    backface-visibility: hidden;
  }

  .palette.open {
    transform: translate3d(0, 0, 0);
    pointer-events: auto;
  }

  .dock-fillet {
    position: absolute;
    top: 0;
    z-index: 2;
    display: block;
    overflow: visible;
    pointer-events: none;
    transform: scale(0);
    opacity: 0;
    transition:
      transform 190ms var(--ease-out),
      opacity 110ms ease;
    will-change: transform, opacity;
  }

  .palette-clip.open .dock-fillet {
    transform: scale(1);
    opacity: 1;
  }

  .fillet-tl {
    left: 1px;
    transform-origin: top right;
  }

  .fillet-tr {
    right: 1px;
    transform-origin: top left;
  }

  .input-row {
    display: flex;
    align-items: center;
    gap: 10px;
    padding: 12px 16px;
    border-bottom: 1px solid var(--edge);
  }

  .search-icon {
    color: var(--text-2);
    display: flex;
  }

  .palette-input {
    flex: 1 1 auto;
    border: none;
    background: transparent;
    color: var(--text);
    font-size: 14.5px;
  }

  .palette-input:focus {
    outline: none;
  }

  .palette-input::placeholder {
    color: var(--text-2);
  }

  .esc-hint {
    font-family: var(--font-ui);
    font-size: 11px;
    color: var(--text-2);
    padding: 2px 6px;
    border-radius: 5px;
    border: 1px solid var(--edge);
  }

  .results-section {
    padding: 10px 8px;
  }

  .group-label {
    font-size: 10px;
    font-weight: 600;
    letter-spacing: 0.06em;
    color: var(--text-2);
    padding: 2px 10px 8px;
  }

  .results-list {
    max-height: 360px;
    overflow-y: auto;
    display: flex;
    flex-direction: column;
    gap: 2px;
    scroll-padding-block: 6px;
  }

  .result-row {
    width: 100%;
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 12px;
    padding: 9px 12px;
    border-radius: var(--r-control);
    text-align: left;
    transition: background-color 100ms var(--ease-out);
  }

  .result-row.selected {
    background: var(--hover);
  }

  .result-text {
    min-width: 0;
    flex: 1 1 auto;
  }

  .result-head {
    display: flex;
    align-items: center;
    gap: 8px;
  }

  .result-title {
    font-size: 13.5px;
    font-weight: 500;
    color: var(--text);
  }

  .result-badge {
    font-size: 10.5px;
    font-weight: 500;
    color: var(--accent);
    background: var(--accent-soft);
    padding: 1px 6px;
    border-radius: 999px;
    white-space: nowrap;
  }

  .result-arabic {
    font-family: var(--font-arabic);
    font-size: 17px;
    line-height: 1.75;
    color: var(--text);
    margin-top: 2px;
    white-space: nowrap;
    overflow: hidden;
    text-overflow: ellipsis;
  }

  .result-sub {
    font-size: 12px;
    color: var(--text-2);
    margin-top: 2px;
    white-space: nowrap;
    overflow: hidden;
    text-overflow: ellipsis;
  }

  .hl {
    background: var(--accent-soft);
    color: var(--text);
    border-radius: 3px;
    padding: 0 2px;
  }

  .enter-hint {
    font-size: 13px;
    color: var(--text-2);
    flex: 0 0 auto;
  }

  .empty {
    padding: 24px 12px;
    text-align: center;
    font-size: 13px;
    color: var(--text-2);
  }

  .mobile-close-btn {
    display: none;
  }

  /* Mobile full-width fluid liquid search dock flush to topbar (<= 720px) */
  @media (max-width: 720px) {
    .scrim {
      top: 52px;
      left: 0;
      right: 0;
      bottom: 0;
      border-radius: 0;
    }

    .palette-clip {
      top: 52px;
      left: 0;
      right: 0;
      transform: none;
      width: 100%;
      padding: 0 0 16px;
    }

    .palette {
      width: 100%;
      border-radius: 0 0 16px 16px;
    }

    .dock-fillet {
      display: none;
    }

    .input-row {
      padding: 10px 12px 10px 14px;
    }

    .palette-input {
      font-size: 16px;
    }

    .esc-hint,
    .enter-hint {
      display: none;
    }

    .mobile-close-btn {
      display: inline-flex;
      align-items: center;
      justify-content: center;
      width: 36px;
      height: 36px;
      border-radius: 8px;
      color: var(--text-2);
      flex-shrink: 0;
    }

    .results-list {
      max-height: 68dvh;
    }

    .result-row {
      padding: 12px;
    }
  }
</style>
