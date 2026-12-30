/**
 * Downloads all 604 official KFGQPC Medina Mushaf vector SVG pages
 * (with embedded interactive ayahPolygon outlines) from quran-ws/quran-svg
 * into public/mushaf-svg/001.svg .. 604.svg.
 */
import { existsSync } from 'node:fs';
import { mkdir, writeFile } from 'node:fs/promises';
import { join } from 'node:path';

const BASE = 'https://raw.githubusercontent.com/quran-ws/quran-svg/main/mushafs/hafs/kfqc/svg';
const OUT_DIR = join(process.cwd(), 'public', 'mushaf-svg');

async function downloadOne(page: number): Promise<boolean> {
  const name = String(page).padStart(3, '0') + '.svg';
  const outPath = join(OUT_DIR, name);
  if (existsSync(outPath)) return false;

  for (let attempt = 1; attempt <= 5; attempt++) {
    try {
      const res = await fetch(`${BASE}/${name}`);
      if (!res.ok) throw new Error(`HTTP ${res.status} for ${name}`);
      const text = await res.text();
      await writeFile(outPath, text);
      return true;
    } catch (err) {
      if (attempt === 5) throw err;
      await new Promise((r) => setTimeout(r, attempt * 600));
    }
  }
  return false;
}

async function main() {
  await mkdir(OUT_DIR, { recursive: true });
  const BATCH = 24;
  let downloaded = 0;

  for (let start = 1; start <= 604; start += BATCH) {
    const end = Math.min(604, start + BATCH - 1);
    const ids = Array.from({ length: end - start + 1 }, (_, i) => start + i);
    const res = await Promise.all(ids.map((p) => downloadOne(p)));
    downloaded += res.filter(Boolean).length;
    if (start === 1 || end % 96 < BATCH || end === 604) {
      console.log(`  SVG pages ${start}..${end} ready (${downloaded} downloaded)`);
    }
  }
  console.log('All 604 Medina Mushaf vector SVGs ready in public/mushaf-svg/!');
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
