<script lang="ts">
  import { tick } from 'svelte';
  import { loadRussianTranslation, loadTafsirSaadi } from '../lib/data';
  import { directionalPop, scrimFade } from '../lib/motion';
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
      loadTafsirSaadi().catch(() => null),
    ]).then(([tr, tafsir]) => {
      buildQuranSearchIndexAsync(pages, tr, tafsir, (ready) => {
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

  const items = $derived<SearchResultItem[]>(
    searchIndex ? searchQuran(query, meta, searchIndex) : []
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

{#if reader.paletteOpen}
  <!-- svelte-ignore a11y_click_events_have_key_events a11y_no_static_element_interactions -->
  <div
    class="scrim"
    onclick={() => (reader.paletteOpen = false)}
    transition:scrimFade={{ duration: 145 }}
  >
    <div
      class="palette"
      role="dialog"
      aria-modal="true"
      aria-label="Быстрый переход и поиск"
      onclick={(e) => e.stopPropagation()}
      transition:directionalPop={{ duration: 170, origin: 'top right', x: 10, y: -10, startScale: 0.94 }}
    >
      <div class="input-row">
        <span class="search-icon"><Icon name="search" size={16} /></span>
        <input
          bind:this={inputEl}
          type="text"
          class="palette-input"
          placeholder="Аят 2:255, сура, поиск по-русски, по-арабски или по смыслу..."
          bind:value={query}
          onkeydown={onKeydown}
        />
        <kbd class="esc-hint">Esc</kbd>
        <button
          type="button"
          class="mobile-close-btn"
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
{/if}

<style>
  .scrim {
    position: fixed;
    inset: 0;
    z-index: 90;
    background: var(--scrim);
    display: flex;
    align-items: flex-start;
    justify-content: center;
    padding: min(14vh, 120px) 20px 24px;
  }

  .palette {
    width: min(580px, 100%);
    background: var(--surface-elevated);
    border: 1px solid var(--edge);
    border-radius: var(--r-panel);
    box-shadow: 0 22px 60px rgba(0, 0, 0, 0.24);
    overflow: hidden;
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

  /* Mobile full-width search sheet (<= 720px) */
  @media (max-width: 720px) {
    .scrim {
      padding: 8px 10px 16px;
    }

    .palette {
      border-radius: 14px;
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
