/**
 * Registers official KFGQPC QPC V4 COLRv1 Tajweed per-page fonts (/fonts/qcf-v4/p{N}.woff2)
 * via synchronous CSSOM `@font-face` + `@font-palette-values` rules so BOTH WebKitGTK (Linux)
 * and Chromium WebView (Android) load every page reliably with zero `document.fonts.load` hangs
 * and full Dark Mode Tajweed support (base-palette: 1 = #ffffff ink + vivid dark Tajweed).
 */

const injectedRules = new Set<number>();
let styleEl: HTMLStyleElement | null = null;

export function getTajweedFontFamily(pageNumber: number): string {
  return `QCF4-P${pageNumber}`;
}

export function getTajweedDarkPaletteName(pageNumber: number): string {
  return `--qcf4-dark-${pageNumber}`;
}

export function ensureTajweedFontCss(pageNumber: number): void {
  if (pageNumber < 1 || pageNumber > 604) return;
  if (injectedRules.has(pageNumber) || typeof document === 'undefined') return;

  if (!styleEl) {
    styleEl = document.createElement('style');
    styleEl.id = 'qcf4-tajweed-fonts';
    document.head.appendChild(styleEl);
  }

  const family = getTajweedFontFamily(pageNumber);
  const darkPalette = getTajweedDarkPaletteName(pageNumber);
  const url = `/fonts/qcf-v4/p${pageNumber}.woff2`;

  const faceRule = `@font-face { font-family: "${family}"; src: url("${url}") format("woff2"); font-display: block; }`;
  const paletteRule = `@font-palette-values ${darkPalette} { font-family: "${family}"; base-palette: 1; }`;

  const sheet = styleEl.sheet;
  if (sheet) {
    try {
      sheet.insertRule(faceRule, sheet.cssRules.length);
      sheet.insertRule(paletteRule, sheet.cssRules.length);
      injectedRules.add(pageNumber);
      return;
    } catch {
      // Fallback to text node if browser rejects @font-palette-values via insertRule
    }
  }

  styleEl.appendChild(document.createTextNode(`${faceRule}\n${paletteRule}\n`));
  injectedRules.add(pageNumber);
}

/**
 * Best-effort background preload for neighbor pages (never blocks rendering).
 */
export function preloadTajweedFont(pageNumber: number): void {
  if (pageNumber < 1 || pageNumber > 604 || typeof document === 'undefined') return;
  ensureTajweedFontCss(pageNumber);
  const family = getTajweedFontFamily(pageNumber);
  try {
    void document.fonts.load(`34px "${family}"`, '\uFC41').catch(() => {});
  } catch {
    // Ignore
  }
}
