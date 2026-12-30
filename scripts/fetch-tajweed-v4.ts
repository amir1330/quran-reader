/**
 * Downloads official Quran.com QPC V4 COLRv1 Tajweed fonts (p1..p604.woff2)
 * and per-ayah code_v2 glyph strings (public/data/ayah-v2-codes.json)
 * so the Ayah modal renders 100% authentic KFGQPC Medina Mushaf calligraphy
 * with baked-in Tajweed colors and ZERO inline-span shaping bugs.
 */
import { existsSync } from 'node:fs';
import { mkdir, writeFile } from 'node:fs/promises';
import { join } from 'node:path';

const API = 'https://api.quran.com/api/v4';
const FONT_BASE = 'https://verses.quran.foundation/fonts/quran/hafs/v4/colrv1/woff2';
const CODES_OUT = join(process.cwd(), 'public', 'data', 'ayah-v2-codes.json');
const FONTS_DIR = join(process.cwd(), 'public', 'fonts', 'qcf-v4');

async function fetchRetry(url: string, asBuf = false): Promise<any> {
  for (let attempt = 1; attempt <= 5; attempt++) {
    try {
      const res = await fetch(url);
      if (!res.ok) throw new Error(`HTTP ${res.status} for ${url}`);
      return asBuf ? Buffer.from(await res.arrayBuffer()) : res.json();
    } catch (err) {
      if (attempt === 5) throw err;
      await new Promise((r) => setTimeout(r, attempt * 500));
    }
  }
}

async function main() {
  await mkdir(FONTS_DIR, { recursive: true });

  console.log('1/2 Fetching per-ayah code_v2 glyphs (pages 1..604)...');
  const codes: Record<string, [number, string]> = {};
  const PAGE_BATCH = 24;
  for (let start = 1; start <= 604; start += PAGE_BATCH) {
    const end = Math.min(604, start + PAGE_BATCH - 1);
    const ids = Array.from({ length: end - start + 1 }, (_, i) => start + i);
    const results = await Promise.all(
      ids.map(async (p) => {
        const verses: any[] = [];
        let apiPage = 1;
        while (true) {
          const data = await fetchRetry(
            `${API}/verses/by_page/${p}?words=true&per_page=50&page=${apiPage}&word_fields=code_v2,v2_page`
          );
          verses.push(...data.verses);
          if (!data.pagination?.next_page) break;
          apiPage = data.pagination.next_page;
        }
        return { p, verses };
      })
    );
    for (const { p, verses } of results) {
      for (const v of verses) {
        const words = (v.words as any[]) ?? [];
        const glyphs = words
          .map((w) => w.code_v2 as string)
          .filter(Boolean)
          .join(' ');
        const fontPage = Number(words[0]?.v2_page ?? v.v2_page ?? p);
        if (glyphs) codes[v.verse_key as string] = [fontPage, glyphs];
      }
    }
    if (start === 1 || end % 120 < PAGE_BATCH || end === 604) {
      console.log(`  codes pages ${start}..${end} done`);
    }
  }
  await writeFile(CODES_OUT, JSON.stringify(codes));
  console.log(`Saved ${Object.keys(codes).length} ayah glyph strings to ${CODES_OUT}`);

  console.log('2/2 Downloading 604 QPC V4 COLRv1 Tajweed fonts...');
  const FONT_BATCH = 32;
  let downloaded = 0;
  for (let start = 1; start <= 604; start += FONT_BATCH) {
    const end = Math.min(604, start + FONT_BATCH - 1);
    const ids = Array.from({ length: end - start + 1 }, (_, i) => start + i);
    await Promise.all(
      ids.map(async (p) => {
        const outPath = join(FONTS_DIR, `p${p}.woff2`);
        if (existsSync(outPath)) return;
        const buf = await fetchRetry(`${FONT_BASE}/p${p}.woff2`, true);
        await writeFile(outPath, buf);
        downloaded++;
      })
    );
    if (end % 128 < FONT_BATCH || end === 604) {
      console.log(`  v4 fonts ${start}..${end} ready (${downloaded} newly downloaded)`);
    }
  }
  console.log('All 604 QPC V4 COLRv1 Tajweed fonts ready offline!');
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
