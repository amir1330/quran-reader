/**
 * Loads official KFGQPC QPC V4 COLRv1 Tajweed per-page fonts (/fonts/qcf-v4/p{N}.woff2)
 * for zero-misalignment, color-coded Medina Mushaf calligraphy in the Ayah modal.
 */

const loaded = new Set<number>();
const inflight = new Map<number, Promise<void>>();

export function getTajweedFontFamily(pageNumber: number): string {
  return `QCF4-P${pageNumber}`;
}

export async function ensureTajweedFont(pageNumber: number): Promise<void> {
  if (pageNumber < 1 || pageNumber > 604) return;
  if (loaded.has(pageNumber)) return;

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
