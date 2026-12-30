/**
 * Loads official KFGQPC QPC V4 COLRv1 Tajweed per-page fonts (/fonts/qcf-v4/p{N}.woff2)
 * for zero-misalignment, color-coded Medina Mushaf calligraphy in the Ayah modal.
 *
 * Uses CSS `@font-face` + `@font-palette-values` (base-palette: 1 = official Dark Tajweed
 * with #ffffff base ink) instead of JS `new FontFace()` because WebKitGTK only matches
 * `@font-palette-values` against CSS-declared `@font-face` rules.
 */

const loaded = new Set<number>();
const inflight = new Map<number, Promise<void>>();
const injectedRules = new Set<number>();

let styleEl: HTMLStyleElement | null = null;

export function getTajweedFontFamily(pageNumber: number): string {
  return `QCF4-P${pageNumber}`;
}

export function getTajweedDarkPaletteName(pageNumber: number): string {
  return `--qcf4-dark-${pageNumber}`;
}

function ensureCssRules(pageNumber: number): void {
  if (injectedRules.has(pageNumber) || typeof document === 'undefined') return;
  if (!styleEl) {
    styleEl = document.createElement('style');
    styleEl.id = 'qcf4-tajweed-fonts';
    document.head.appendChild(styleEl);
  }
  const family = getTajweedFontFamily(pageNumber);
  const darkPalette = getTajweedDarkPaletteName(pageNumber);
  const url = `/fonts/qcf-v4/p${pageNumber}.woff2`;
  styleEl.appendChild(
    document.createTextNode(
      `@font-face { font-family: "${family}"; src: url("${url}") format("woff2"); font-display: block; }\n` +
        `@font-palette-values ${darkPalette} { font-family: "${family}"; base-palette: 1; }\n`
    )
  );
  injectedRules.add(pageNumber);
}

export async function ensureTajweedFont(pageNumber: number): Promise<void> {
  if (pageNumber < 1 || pageNumber > 604) return;
  ensureCssRules(pageNumber);
  if (loaded.has(pageNumber)) return;

  const existing = inflight.get(pageNumber);
  if (existing) return existing;

  const family = getTajweedFontFamily(pageNumber);

  const promise = (async () => {
    try {
      await document.fonts.load(`34px "${family}"`, '\uFC41');
      loaded.add(pageNumber);
    } catch {
      // Fallback to Unicode text if font isn't present yet
    } finally {
      inflight.delete(pageNumber);
    }
  })();

  inflight.set(pageNumber, promise);
  return promise;
}
