<script lang="ts">
  import { findVerseText, loadRussianTranslation, loadTafsirSaadi } from '../lib/data';
  import {
    buildQuranSearchIndexAsync,
    searchQuran,
    type QuranSearchIndex,
    type SearchResultItem,
  } from '../lib/search-index';
  import { reader } from '../lib/state.svelte';
  import { SURAH_AR_HARAKAT } from '../lib/surah-ar';
  import type { MetaData, PageVerse, SidebarTab } from '../lib/types';
  import Icon from './Icon.svelte';

  interface Props {
    meta: MetaData;
    pages: PageVerse[][];
  }

  let { meta, pages }: Props = $props();
  let filter = $state('');
  let listEl = $state<HTMLDivElement | null>(null);
  let searchIndex = $state.raw<QuranSearchIndex | null>(null);
  let indexLoading = $state(false);
  let indexStarted = false;

  function ensureSearchIndex() {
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

  const hasQuery = $derived(filter.trim().length > 0);

  const searchResults = $derived<SearchResultItem[]>(
    hasQuery && searchIndex ? searchQuran(filter, meta, searchIndex) : []
  );

  function chooseSearchResult(item: SearchResultItem) {
    filter = '';
    reader.sidebarOpen = false;
    reader.goToPage(item.page);
    reader.selectedAyahKey = null;
    if (item.ayah) {
      reader.openAyah({
        s: item.ayah.s,
        a: item.ayah.a,
        text: item.ayah.text,
        page: item.page,
      });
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

  $effect(() => {
    if (reader.sidebarOpen && listEl) {
      requestAnimationFrame(() => {
        const activeRow = listEl?.querySelector('.row.active');
        if (activeRow) activeRow.scrollIntoView({ block: 'center', behavior: 'instant' });
      });
    }
  });

  const tabs: { id: SidebarTab; label: string }[] = [
    { id: 'surahs', label: 'СУРЫ' },
    { id: 'juzs', label: 'ДЖУЗЫ' },
    { id: 'hizbs', label: 'ХИЗБЫ' },
    { id: 'favorites', label: 'ИЗБРАННОЕ' },
  ];

  const currentFirstVerse = $derived(pages[reader.page - 1]?.[0]);
  const currentSurahId = $derived(currentFirstVerse?.s ?? 1);
  const currentJuzId = $derived(currentFirstVerse?.j ?? 1);
  const currentHizbId = $derived(currentFirstVerse?.h ?? 1);

  const filteredSurahs = $derived(() => {
    const q = filter.trim().toLowerCase();
    if (!q) return meta.surahs;
    return meta.surahs.filter(
      (s) =>
        String(s.id) === q ||
        s.nameRu.toLowerCase().includes(q) ||
        s.meaningRu.toLowerCase().includes(q) ||
        s.nameEn.toLowerCase().includes(q) ||
        s.nameAr.includes(filter.trim())
    );
  });

  const filteredJuzs = $derived(() => {
    const q = filter.trim().toLowerCase();
    if (!q) return meta.juzs;
    return meta.juzs.filter(
      (j) => String(j.id).includes(q) || j.surahNameRu.toLowerCase().includes(q)
    );
  });

  const filteredHizbs = $derived(() => {
    const q = filter.trim().toLowerCase();
    if (!q) return meta.hizbs;
    return meta.hizbs.filter(
      (h) => String(h.id).includes(q) || h.surahNameRu.toLowerCase().includes(q)
    );
  });

  const favoriteItems = $derived(() => {
    const q = filter.trim().toLowerCase();
    return reader.favorites
      .map((key) => {
        const [sStr, aStr] = key.split(':');
        const s = Number(sStr);
        const a = Number(aStr);
        const surah = meta.surahs[s - 1];
        const found = findVerseText(pages, s, a);
        return { key, s, a, surah, page: found?.page ?? 1, text: found?.text ?? '' };
      })
      .filter((item) => {
        if (!item.surah) return false;
        if (!q) return true;
        return item.key.includes(q) || item.surah.nameRu.toLowerCase().includes(q);
      });
  });

  function jumpToPage(p: number) {
    reader.goToPage(p);
    reader.selectedAyahKey = null;
    if (window.innerWidth < 1100) {
      reader.sidebarOpen = false;
    }
  }
</script>

<div class="sidebar-body" class:visible={reader.sidebarOpen} aria-hidden={!reader.sidebarOpen}>
  <div class="search-wrap">
    <span class="search-icon"><Icon name="search" size={14} /></span>
    <input
      type="text"
      class="search-input"
      placeholder="Поиск суры, аята 2:255, перевода..."
      bind:value={filter}
      onfocus={ensureSearchIndex}
      oninput={ensureSearchIndex}
      tabindex={reader.sidebarOpen ? 0 : -1}
      aria-label="Поиск по Корану"
    />
    {#if filter}
      <button
        type="button"
        class="clear-btn"
        onclick={() => (filter = '')}
        aria-label="Очистить"
      >
        <Icon name="close" size={12} />
      </button>
    {/if}
  </div>

  {#if !hasQuery}
    <nav class="tabs" role="tablist">
      {#each tabs as tab (tab.id)}
        <button
          type="button"
          role="tab"
          class="tab-btn"
          class:active={reader.sidebarTab === tab.id}
          aria-selected={reader.sidebarTab === tab.id}
          tabindex={reader.sidebarOpen ? 0 : -1}
          onclick={() => (reader.sidebarTab = tab.id)}
        >
          {tab.label}
        </button>
      {/each}
    </nav>
  {/if}

  <div bind:this={listEl} class="list-scroll">
    {#if hasQuery}
      {#if indexLoading && !searchIndex}
        <div class="empty-state">
          <div class="empty-sub">Подготовка поиска…</div>
        </div>
      {:else if searchResults.length === 0}
        <div class="empty-state">
          <div class="empty-title">Ничего не найдено</div>
          <div class="empty-sub">Попробуйте аят (2:255), суру, арабский или русский текст</div>
        </div>
      {:else}
        {#each searchResults as item (item.id)}
          <button
            type="button"
            class="row search-row"
            tabindex={reader.sidebarOpen ? 0 : -1}
            onclick={() => chooseSearchResult(item)}
          >
            <span class="row-main">
              <span class="search-head">
                <span class="row-title">{item.title}</span>
                {#if item.badge}
                  <span class="search-badge">{item.badge}</span>
                {/if}
              </span>
              {#if item.arabicSnippet}
                <span class="search-arabic" dir="rtl" lang="ar">{item.arabicSnippet}</span>
              {/if}
              {#if item.subtitle}
                <span class="row-sub">
                  {#each splitHighlight(item.subtitle, item.highlightTerms) as part}
                    {#if part.match}
                      <mark class="hl">{part.text}</mark>
                    {:else}
                      {part.text}
                    {/if}
                  {/each}
                </span>
              {/if}
            </span>
          </button>
        {/each}
      {/if}
    {:else if reader.sidebarTab === 'surahs'}
      {#if filteredSurahs().length === 0}
        <div class="empty-state">
          <div class="empty-title">Ничего не найдено</div>
          <div class="empty-sub">Попробуйте другое название или номер</div>
        </div>
      {:else}
        {#each filteredSurahs() as s (s.id)}
          {@const active = s.id === currentSurahId}
          <button
            type="button"
            class="row"
            class:active
            tabindex={reader.sidebarOpen ? 0 : -1}
            onclick={() => jumpToPage(s.pages[0])}
          >
            <span class="num-pill" class:active>{s.id}</span>
            <span class="row-main">
              <span class="row-title">{s.meaningRu || s.nameRu}</span>
              <span class="row-sub">{s.versesCount} аятов</span>
            </span>
            <span class="surah-ar" dir="rtl" lang="ar">{SURAH_AR_HARAKAT[s.id - 1] ?? s.nameAr}</span>
          </button>
        {/each}
      {/if}
    {:else if reader.sidebarTab === 'juzs'}
      {#each filteredJuzs() as j (j.id)}
        {@const active = j.id === currentJuzId}
        {@const surah = meta.surahs[j.surahId - 1]}
        <button
          type="button"
          class="row"
          class:active
          tabindex={reader.sidebarOpen ? 0 : -1}
          onclick={() => jumpToPage(j.startPage)}
        >
          <span class="num-pill" class:active>{j.id}</span>
          <span class="row-main">
            <span class="row-title">Джуз {j.id}</span>
            <span class="row-sub">{surah?.meaningRu || j.surahNameRu} · {j.firstVerseKey}</span>
          </span>
          <span class="surah-ar" dir="rtl" lang="ar">{SURAH_AR_HARAKAT[j.surahId - 1] ?? surah?.nameAr ?? ''}</span>
        </button>
      {/each}
    {:else if reader.sidebarTab === 'hizbs'}
      {#each filteredHizbs() as h (h.id)}
        {@const active = h.id === currentHizbId}
        {@const surah = meta.surahs[h.surahId - 1]}
        <button
          type="button"
          class="row"
          class:active
          tabindex={reader.sidebarOpen ? 0 : -1}
          onclick={() => jumpToPage(h.startPage)}
        >
          <span class="num-pill" class:active>{h.id}</span>
          <span class="row-main">
            <span class="row-title">Хизб {h.id}</span>
            <span class="row-sub">Джуз {h.juz} · {surah?.meaningRu || h.surahNameRu}</span>
          </span>
          <span class="surah-ar" dir="rtl" lang="ar">{SURAH_AR_HARAKAT[h.surahId - 1] ?? surah?.nameAr ?? ''}</span>
        </button>
      {/each}
    {:else}
      {#if favoriteItems().length === 0}
        <div class="empty-state">
          <div class="empty-title">Нет избранных аятов</div>
          <div class="empty-sub">Отметьте любой аят звёздочкой в панели аята</div>
        </div>
      {:else}
        {#each favoriteItems() as fav (fav.key)}
          <button
            type="button"
            class="row"
            tabindex={reader.sidebarOpen ? 0 : -1}
            onclick={() => {
              reader.sidebarOpen = false;
              reader.goToPage(fav.page);
              reader.openAyah({ s: fav.s, a: fav.a, text: fav.text, page: fav.page });
            }}
          >
            <span class="num-pill active">★</span>
            <span class="row-main">
              <span class="row-title">{fav.surah.meaningRu || fav.surah.nameRu}</span>
              <span class="row-sub">Аят {fav.a}</span>
            </span>
            <span class="surah-ar" dir="rtl" lang="ar">{SURAH_AR_HARAKAT[fav.s - 1] ?? fav.surah.nameAr}</span>
          </button>
        {/each}
      {/if}
    {/if}
  </div>
</div>

<style>
  .sidebar-body {
    width: var(--sidebar-w);
    height: 100%;
    display: flex;
    flex-direction: column;
    padding-top: 8px;
    opacity: 0;
    pointer-events: none;
    transition: opacity 160ms var(--ease-out);
  }

  .sidebar-body.visible {
    opacity: 1;
    pointer-events: auto;
  }

  .search-wrap {
    position: relative;
    margin: 2px 14px 10px;
    display: flex;
    align-items: center;
  }

  .search-icon {
    position: absolute;
    left: 10px;
    color: var(--text-2);
    display: flex;
    pointer-events: none;
  }

  .search-input {
    width: 100%;
    height: 34px;
    padding: 0 28px 0 32px;
    border-radius: var(--r-control);
    border: 1px solid transparent;
    background: var(--canvas);
    color: var(--text);
    font-size: 13px;
    transition: border-color 110ms var(--ease-out), background-color 110ms var(--ease-out);
  }

  .search-input::placeholder {
    color: var(--text-2);
  }

  .search-input:focus {
    outline: none;
    border-color: var(--accent);
    background: var(--surface);
  }

  .clear-btn {
    position: absolute;
    right: 6px;
    width: 22px;
    height: 22px;
    border-radius: 99px;
    display: flex;
    align-items: center;
    justify-content: center;
    color: var(--text-2);
  }

  .clear-btn:hover {
    background: var(--hover);
    color: var(--text);
  }

  .tabs {
    display: flex;
    align-items: center;
    gap: 2px;
    padding: 0 14px;
    border-bottom: 1px solid var(--edge);
  }

  .tab-btn {
    position: relative;
    padding: 7px 6px 9px;
    font-size: 10.5px;
    font-weight: 600;
    letter-spacing: 0.05em;
    color: var(--text-2);
    transition: color 110ms var(--ease-out);
  }

  .tab-btn:hover {
    color: var(--text);
  }

  .tab-btn.active {
    color: var(--accent);
  }

  .tab-btn.active::after {
    content: '';
    position: absolute;
    left: 4px;
    right: 4px;
    bottom: -1px;
    height: 2px;
    border-radius: 2px;
    background: var(--accent);
  }

  .list-scroll {
    flex: 1 1 auto;
    min-height: 0;
    overflow-y: auto;
    padding: 8px 8px;
    display: flex;
    flex-direction: column;
    gap: 2px;
  }

  .row {
    width: 100%;
    display: flex;
    align-items: center;
    gap: 10px;
    padding: 8px 10px;
    border-radius: var(--r-control);
    text-align: left;
    transition: background-color 110ms var(--ease-out);
  }

  .row:hover {
    background: var(--hover);
  }

  .row.active {
    background: var(--accent-bg);
  }

  .num-pill {
    flex: 0 0 26px;
    height: 26px;
    border-radius: 999px;
    display: inline-flex;
    align-items: center;
    justify-content: center;
    font-size: 11px;
    font-weight: 600;
    background: var(--canvas);
    color: var(--text-2);
  }

  .num-pill.active {
    background: var(--accent);
    color: var(--accent-fg);
  }

  .row-main {
    flex: 1 1 auto;
    min-width: 0;
    display: flex;
    flex-direction: column;
  }

  .row-title {
    font-size: 13px;
    font-weight: 500;
    color: var(--text);
    white-space: nowrap;
    overflow: hidden;
    text-overflow: ellipsis;
  }

  .row-sub {
    font-size: 11px;
    color: var(--text-2);
    margin-top: 1px;
  }

  .surah-ar {
    flex: 0 0 auto;
    font-family: var(--font-ar);
    font-size: 18px;
    line-height: 1.4;
    color: var(--text);
  }

  .row-meta {
    flex: 0 0 auto;
    font-size: 11px;
    color: var(--text-2);
  }

  .search-row {
    align-items: flex-start;
    padding: 9px 10px;
  }

  .search-head {
    display: flex;
    align-items: center;
    gap: 6px;
  }

  .search-badge {
    font-size: 10px;
    font-weight: 500;
    color: var(--accent);
    background: var(--accent-bg);
    padding: 1px 6px;
    border-radius: 999px;
    white-space: nowrap;
  }

  .search-arabic {
    font-family: var(--font-ar);
    font-size: 16px;
    line-height: 1.7;
    color: var(--text);
    white-space: nowrap;
    overflow: hidden;
    text-overflow: ellipsis;
  }

  .hl {
    background: var(--accent-bg);
    color: var(--accent);
    border-radius: 3px;
    padding: 0 2px;
  }

  .empty-state {
    padding: 36px 16px;
    text-align: center;
  }

  .empty-title {
    font-size: 13.5px;
    font-weight: 500;
    color: var(--text);
  }

  .empty-sub {
    font-size: 12px;
    color: var(--text-2);
    margin-top: 6px;
    line-height: 1.45;
  }
</style>
