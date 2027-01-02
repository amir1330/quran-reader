import type { MetaData, PageVerse, Surah } from './types';

const ARABIC_DIGITS = ['٠', '١', '٢', '٣', '٤', '٥', '٦', '٧', '٨', '٩'];

export function toArabicIndic(n: number): string {
  return String(n)
    .split('')
    .map((ch) => ARABIC_DIGITS[Number(ch)] ?? ch)
    .join('');
}

export type MushafOverlayPath = [number, number, string]; // [surah, ayah, svgPathD]
export type MushafPageOverlay = [number[], MushafOverlayPath[], MushafOverlayPath[]]; // [bannerYs, hlPaths, hitPaths]

let metaCache: MetaData | null = null;
let pagesCache: PageVerse[][] | null = null;
let translationCache: Record<string, string> | null = null;
let translationPromise: Promise<Record<string, string>> | null = null;
let searchTafsirStemsCache: Record<string, number[]> | null = null;
let searchTafsirStemsPromise: Promise<Record<string, number[]>> | null = null;
let tajweedCodesCache: Record<string, [number, string]> | null = null;
let tajweedCodesPromise: Promise<Record<string, [number, string]>> | null = null;

// Bounded per-Juz LRU caches so idle RAM stays minimal (~60KB overlays, ~300KB tafsir)
const overlayJuzCache = new Map<number, Record<string, MushafPageOverlay>>();
const overlayJuzInflight = new Map<number, Promise<Record<string, MushafPageOverlay>>>();
const tafsirJuzCache = new Map<number, Record<string, string>>();
const tafsirJuzInflight = new Map<number, Promise<Record<string, string>>>();

export async function loadCoreData(): Promise<{
  meta: MetaData;
  pages: PageVerse[][];
}> {
  if (metaCache && pagesCache) {
    return { meta: metaCache, pages: pagesCache };
  }
  const [metaRes, pagesRes] = await Promise.all([
    fetch('/data/meta.json'),
    fetch('/data/pages-uthmani.json'),
  ]);
  if (!metaRes.ok || !pagesRes.ok) {
    throw new Error('Не удалось загрузить локальные данные Мусхафа');
  }
  metaCache = (await metaRes.json()) as MetaData;
  pagesCache = (await pagesRes.json()) as PageVerse[][];
  return { meta: metaCache, pages: pagesCache };
}

export function getPagePrimaryJuz(pageNumber: number): number {
  return pagesCache?.[pageNumber - 1]?.[0]?.j ?? 1;
}

export function getCachedPageOverlay(pageNumber: number): MushafPageOverlay | null {
  const juz = getPagePrimaryJuz(pageNumber);
  const map = overlayJuzCache.get(juz);
  return map ? map[String(pageNumber)] ?? null : null;
}

export async function loadPageOverlay(pageNumber: number): Promise<MushafPageOverlay | null> {
  if (pageNumber < 1 || pageNumber > 604) return null;
  const juz = getPagePrimaryJuz(pageNumber);
  const cached = overlayJuzCache.get(juz);
  if (cached) {
    overlayJuzCache.delete(juz);
    overlayJuzCache.set(juz, cached);
    return cached[String(pageNumber)] ?? null;
  }
  let prom = overlayJuzInflight.get(juz);
  if (!prom) {
    prom = fetch(`/data/overlays-juz/j${juz}.json`)
      .then((r) => {
        if (!r.ok) throw new Error(`Overlay juz ${juz} failed`);
        return r.json() as Promise<Record<string, MushafPageOverlay>>;
      })
      .then((data) => {
        overlayJuzInflight.delete(juz);
        overlayJuzCache.set(juz, data);
        if (overlayJuzCache.size > 4) {
          const oldest = overlayJuzCache.keys().next().value;
          if (oldest !== undefined) overlayJuzCache.delete(oldest);
        }
        return data;
      })
      .catch(() => {
        overlayJuzInflight.delete(juz);
        return {};
      });
    overlayJuzInflight.set(juz, prom);
  }
  const map = await prom;
  return map[String(pageNumber)] ?? null;
}

export async function loadTafsirJuzForPage(pageNumber: number): Promise<Record<string, string>> {
  const juz = getPagePrimaryJuz(pageNumber);
  const cached = tafsirJuzCache.get(juz);
  if (cached) {
    tafsirJuzCache.delete(juz);
    tafsirJuzCache.set(juz, cached);
    return cached;
  }
  let prom = tafsirJuzInflight.get(juz);
  if (!prom) {
    prom = fetch(`/data/tafsir-juz/j${juz}.json`)
      .then((r) => {
        if (!r.ok) throw new Error(`Tafsir juz ${juz} failed`);
        return r.json() as Promise<Record<string, string>>;
      })
      .then((data) => {
        tafsirJuzInflight.delete(juz);
        tafsirJuzCache.set(juz, data);
        if (tafsirJuzCache.size > 3) {
          const oldest = tafsirJuzCache.keys().next().value;
          if (oldest !== undefined) tafsirJuzCache.delete(oldest);
        }
        return data;
      })
      .catch(() => {
        tafsirJuzInflight.delete(juz);
        return {};
      });
    tafsirJuzInflight.set(juz, prom);
  }
  return prom;
}

export async function loadRussianTranslation(): Promise<Record<string, string>> {
  if (translationCache) return translationCache;
  if (!translationPromise) {
    translationPromise = fetch('/data/translation-ru.json')
      .then((r) => {
        if (!r.ok) throw new Error('Не удалось загрузить перевод');
        return r.json() as Promise<Record<string, string>>;
      })
      .then((data) => {
        translationCache = data;
        return data;
      });
  }
  return translationPromise;
}

export async function loadSearchTafsirStems(): Promise<Record<string, number[]>> {
  if (searchTafsirStemsCache) return searchTafsirStemsCache;
  if (!searchTafsirStemsPromise) {
    searchTafsirStemsPromise = fetch('/data/search-tafsir-stems.json')
      .then((r) => {
        if (!r.ok) throw new Error('Не удалось загрузить индекс тафсира');
        return r.json() as Promise<Record<string, number[]>>;
      })
      .then((data) => {
        searchTafsirStemsCache = data;
        return data;
      });
  }
  return searchTafsirStemsPromise;
}

export async function loadAyahV2Codes(): Promise<Record<string, [number, string]>> {
  if (tajweedCodesCache) return tajweedCodesCache;
  if (!tajweedCodesPromise) {
    tajweedCodesPromise = fetch('/data/ayah-v2-codes.json')
      .then((r) => {
        if (!r.ok) throw new Error('Не удалось загрузить глифы таджвида');
        return r.json() as Promise<Record<string, [number, string]>>;
      })
      .then((data) => {
        tajweedCodesCache = data;
        return data;
      });
  }
  return tajweedCodesPromise;
}

/**
 * Looks up Tafsir As-Saadi for (surah, ayah).
 * Grouped commentaries are stored under the LAST ayah of the group (e.g. 77:20–22 under 77:22),
 * so only that ayah returns the tafsir; earlier ayahs in the group return null.
 */
export function lookupTafsirSaadi(
  map: Record<string, string> | null,
  s: number,
  a: number
): { text: string } | null {
  if (!map) return null;
  const direct = map[`${s}:${a}`];
  return direct ? { text: direct } : null;
}

export function getPageVerses(pages: PageVerse[][], pageNumber: number): PageVerse[] {
  return pages[pageNumber - 1] ?? [];
}

export function findVerseText(
  pages: PageVerse[][],
  surahId: number,
  ayahNum: number
): { page: number; text: string } | null {
  for (let i = 0; i < pages.length; i++) {
    const list = pages[i];
    for (let j = 0; j < list.length; j++) {
      if (list[j].s === surahId && list[j].a === ayahNum) {
        return { page: i + 1, text: list[j].t };
      }
    }
  }
  return null;
}

export interface PaletteItem {
  id: string;
  title: string;
  subtitle: string;
  page: number;
  ayah?: { s: number; a: number; text: string };
}

export function queryPalette(
  rawQuery: string,
  meta: MetaData,
  pages: PageVerse[][],
  translation: Record<string, string> | null
): PaletteItem[] {
  const q = rawQuery.trim();
  if (!q) {
    const kursi = findVerseText(pages, 2, 255);
    return [
      {
        id: 'quick-kursi',
        title: 'Аят 2:255 — «Аль-Бакара»',
        subtitle: 'Аят аль-Курси · стр. 42',
        page: 42,
        ayah: kursi ? { s: 2, a: 255, text: kursi.text } : undefined,
      },
      {
        id: 'quick-kahf',
        title: 'Сура «Аль-Кахф»',
        subtitle: '18 · Пещера · стр. 293',
        page: meta.surahs[17]?.pages[0] ?? 293,
      },
      {
        id: 'quick-yasin',
        title: 'Сура «Я Син»',
        subtitle: '36 · Йа Син · стр. 440',
        page: meta.surahs[35]?.pages[0] ?? 440,
      },
      {
        id: 'quick-mulk',
        title: 'Сура «Аль-Мульк»',
        subtitle: '67 · Власть · стр. 562',
        page: meta.surahs[66]?.pages[0] ?? 562,
      },
    ];
  }

  const results: PaletteItem[] = [];

  const verseMatch = q.match(/^(\d{1,3})\s*[:.\s]\s*(\d{1,3})$/);
  if (verseMatch) {
    const s = Number(verseMatch[1]);
    const a = Number(verseMatch[2]);
    const surah = meta.surahs[s - 1];
    if (surah && a >= 1 && a <= surah.versesCount) {
      const found = findVerseText(pages, s, a);
      if (found) {
        results.push({
          id: `v-${s}-${a}`,
          title: `Аят ${s}:${a} — «${surah.nameRu}»`,
          subtitle: `Страница ${found.page}`,
          page: found.page,
          ayah: { s, a, text: found.text },
        });
      }
    }
  }

  const numMatch = q.match(/^(\d{1,3})$/);
  if (numMatch) {
    const n = Number(numMatch[1]);
    if (n >= 1 && n <= 604) {
      const firstVerse = pages[n - 1]?.[0];
      const surah = firstVerse ? meta.surahs[firstVerse.s - 1] : null;
      results.push({
        id: `p-${n}`,
        title: `Страница ${n}`,
        subtitle: surah ? `${surah.nameRu} · джуз ${firstVerse.j}` : 'Перейти на страницу',
        page: n,
      });
    }
    if (n >= 1 && n <= 114) {
      const surah = meta.surahs[n - 1];
      results.push({
        id: `s-num-${n}`,
        title: `Сура ${n}. ${surah.nameRu}`,
        subtitle: `${surah.meaningRu} · ${surah.versesCount} аятов · стр. ${surah.pages[0]}`,
        page: surah.pages[0],
      });
    }
    if (n >= 1 && n <= 30) {
      const juz = meta.juzs[n - 1];
      results.push({
        id: `j-num-${n}`,
        title: `Джуз ${n}`,
        subtitle: `С суры «${juz.surahNameRu}» · стр. ${juz.startPage}`,
        page: juz.startPage,
      });
    }
  }

  const lower = q.toLowerCase();
  const matchedSurahs: Surah[] = meta.surahs.filter(
    (s) =>
      s.nameRu.toLowerCase().includes(lower) ||
      s.meaningRu.toLowerCase().includes(lower) ||
      s.nameEn.toLowerCase().includes(lower) ||
      s.nameAr.includes(q)
  );
  for (const s of matchedSurahs.slice(0, 6)) {
    results.push({
      id: `s-${s.id}`,
      title: `Сура «${s.nameRu}»`,
      subtitle: `${s.id} · ${s.meaningRu} · стр. ${s.pages[0]}`,
      page: s.pages[0],
    });
  }

  if (translation && lower.length >= 3 && results.length < 12) {
    let foundCount = 0;
    for (let pIdx = 0; pIdx < pages.length && foundCount < 8; pIdx++) {
      for (const v of pages[pIdx]) {
        const key = `${v.s}:${v.a}`;
        const tr = translation[key];
        if (tr && tr.toLowerCase().includes(lower)) {
          const surah = meta.surahs[v.s - 1];
          const snippet = tr.length > 88 ? tr.slice(0, 88).trim() + '…' : tr;
          results.push({
            id: `tr-${key}`,
            title: `${surah.nameRu} ${key}`,
            subtitle: snippet,
            page: pIdx + 1,
            ayah: { s: v.s, a: v.a, text: v.t },
          });
          foundCount++;
          if (foundCount >= 8) break;
        }
      }
    }
  }

  return results.slice(0, 12);
}
