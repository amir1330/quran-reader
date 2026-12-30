/**
 * Loads official KFGQPC QPC V4 COLRv1 Tajweed per-page fonts (/fonts/qcf-v4/p{N}.woff2)
 * for zero-misalignment, color-coded Medina Mushaf calligraphy in the Ayah modal.
 *
 * QCF4 uses CPAL v0 with Palette 0 = Light Tajweed (#000 ink) and Palette 1 = Dark Tajweed (#fff ink).
 * Because CPAL v0 lacks paletteTypes metadata, CSS `font-palette: dark` is ignored by browsers;
 * we register `@font-palette-values --qcf4-dark-{N} { font-family: "QCF4-P{N}"; base-palette: 1; }`
 * for each loaded page font so Dark Mode gets the authentic built-in Dark Tajweed palette.
 */

const MAX_LOADED_FONTS = 16;
const loadedFaces = new Map<number, FontFace>();
const inflight = new Map<number, Promise<void>>();
const registeredPalettes = new Set<number>();

let paletteStyleEl: HTMLStyleElement | null = null;

export function getTajweedFontFamily(pageNumber: number): string {
  return `QCF4-P${pageNumber}`;
}

export function getTajweedDarkPaletteName(pageNumber: number): string {
  return `--qcf4-dark-${pageNumber}`;
}

function ensureDarkPaletteRule(pageNumber: number): void {
  if (registeredPalettes.has(pageNumber) || typeof document === 'undefined') return;
  if (!paletteStyleEl) {
    paletteStyleEl = document.createElement('style');
    paletteStyleEl.id = 'qcf4-dark-palettes';
    document.head.appendChild(paletteStyleEl);
  }
  const family = getTajweedFontFamily(pageNumber);
  const name = getTajweedDarkPaletteName(pageNumber);
  paletteStyleEl.appendChild(
    document.createTextNode(
      `@font-palette-values ${name} { font-family: "${family}"; base-palette: 1; }\n`
    )
  );
  registeredPalettes.add(pageNumber);
}

export async function ensureTajweedFont(pageNumber: number): Promise<void> {
  if (pageNumber < 1 || pageNumber > 604) return;
  ensureDarkPaletteRule(pageNumber);

  const existingFace = loadedFaces.get(pageNumber);
  if (existingFace) {
    // Refresh LRU order
    loadedFaces.delete(pageNumber);
    loadedFaces.set(pageNumber, existingFace);
    return;
  }

  const existing = inflight.get(pageNumber);
  if (existing) return existing;

  const family = getTajweedFontFamily(pageNumber);
  const url = `/fonts/qcf-v4/p${pageNumber}.woff2`;

  const promise = (async () => {
    try {
      const face = new FontFace(family, `url(${url}) format('woff2')`, {
        display: 'block',
      });
      const ready = await face.load();
      document.fonts.add(ready);
      loadedFaces.set(pageNumber, ready);

      // Keep font memory bounded across long reading sessions
      if (loadedFaces.size > MAX_LOADED_FONTS) {
        const oldestKey = loadedFaces.keys().next().value;
        if (oldestKey !== undefined) {
          const oldFace = loadedFaces.get(oldestKey);
          if (oldFace) document.fonts.delete(oldFace);
          loadedFaces.delete(oldestKey);
        }
      }
    } catch {
      // Fallback to Unicode text if font isn't present yet
    } finally {
      inflight.delete(pageNumber);
    }
  })();

  inflight.set(pageNumber, promise);
  return promise;
}
