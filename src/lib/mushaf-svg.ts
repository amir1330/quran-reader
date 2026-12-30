/**
 * Loads official 1:1 KFGQPC Medina Mushaf vector SVGs from /mushaf-svg/{NNN}.svg
 * with an in-memory LRU cache and neighbor preloading for 0ms page turns.
 */

const MAX_CACHE = 24;
const cache = new Map<number, string>();
const inflight = new Map<number, Promise<string>>();

let surahHeaderInnerCache: string | null = null;
let surahHeaderPromise: Promise<string> | null = null;

export function getCachedSurahHeaderInner(): string | null {
  return surahHeaderInnerCache;
}

export async function loadSurahHeaderInner(): Promise<string> {
  if (surahHeaderInnerCache !== null) return surahHeaderInnerCache;
  if (!surahHeaderPromise) {
    surahHeaderPromise = fetch('/mushaf-svg/surah-header.svg')
      .then((res) => {
        if (!res.ok) throw new Error(`Surah header SVG: HTTP ${res.status}`);
        return res.text();
      })
      .then((raw) => {
        const m = raw.match(/<g\s+transform="scale[^>]*>[\s\S]*<\/g>\s*<\/svg>/i);
        const inner = m ? m[0].replace(/<\/svg>\s*$/i, '') : '';
        surahHeaderInnerCache = inner;
        return inner;
      })
      .catch(() => {
        surahHeaderPromise = null;
        return '';
      });
  }
  return surahHeaderPromise;
}

function pageUrl(page: number): string {
  return `/mushaf-svg/${String(page).padStart(3, '0')}.svg`;
}

export function getCachedPageSvg(page: number): string | null {
  const hit = cache.get(page);
  if (hit !== undefined) {
    // Refresh LRU position
    cache.delete(page);
    cache.set(page, hit);
    return hit;
  }
  return null;
}

export async function loadPageSvg(page: number): Promise<string> {
  if (page < 1 || page > 604) return '';
  const cached = getCachedPageSvg(page);
  if (cached !== null) return cached;

  const existing = inflight.get(page);
  if (existing) return existing;

  const promise = fetch(pageUrl(page))
    .then((res) => {
      if (!res.ok) throw new Error(`SVG page ${page}: HTTP ${res.status}`);
      return res.text();
    })
    .then((raw) => {
      // Strip XML declaration so it mounts cleanly as inline SVG
      const cleaned = raw.replace(/<\?xml[^>]*\?>\s*/i, '');
      cache.set(page, cleaned);
      if (cache.size > MAX_CACHE) {
        const oldestKey = cache.keys().next().value;
        if (oldestKey !== undefined) cache.delete(oldestKey);
      }
      return cleaned;
    })
    .finally(() => {
      inflight.delete(page);
    });

  inflight.set(page, promise);
  return promise;
}

export function preloadNeighborSvgs(page: number): void {
  const neighbors = [page - 2, page - 1, page + 1, page + 2];
  for (const p of neighbors) {
    if (p >= 1 && p <= 604 && !cache.has(p) && !inflight.has(p)) {
      void loadPageSvg(p).catch(() => {});
    }
  }
}
