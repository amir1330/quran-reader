/**
 * Helpers for official KFGQPC QPC V4 COLRv1 Tajweed per-page fonts (/fonts/qcf-v4/p{N}.woff2).
 *
 * All @font-face and @font-palette-values rules are declared statically once in
 * /fonts/qcf-v4/fonts.css (linked from index.html), so preloading NEVER mutates CSSOM
 * or triggers WebKitGTK style invalidation.
 */

const loadedTajweedPages = new Set<number>();

export function getTajweedFontFamily(pageNumber: number): string {
  return `QCF4-P${pageNumber}`;
}

export function getTajweedDarkPaletteName(pageNumber: number): string {
  return `--qcf4-dark-${pageNumber}`;
}

export function ensureTajweedFontCss(_pageNumber: number): void {
  // Static stylesheet /fonts/qcf-v4/fonts.css already declares all 604 faces & palettes.
}

/**
 * Best-effort background preload for the hovered / settled page so clicking an ayah
 * displays Tajweed calligraphy instantaneously (0ms) with zero CSSOM style invalidation.
 */
export function preloadTajweedFont(pageNumber: number): void {
  if (pageNumber < 1 || pageNumber > 604 || typeof document === 'undefined') return;
  if (loadedTajweedPages.has(pageNumber)) return;
  loadedTajweedPages.add(pageNumber);

  const family = getTajweedFontFamily(pageNumber);
  try {
    void document.fonts.load(`34px "${family}"`, '\uFC41').catch(() => {
      loadedTajweedPages.delete(pageNumber);
    });
  } catch {
    loadedTajweedPages.delete(pageNumber);
  }
}
