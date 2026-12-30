/**
 * Fetches the latest (2020+ revised) Elmir Kuliev Russian translation
 * from koran.center (official partner linked from e-minbar.com),
 * verifies exact 6,236-ayah alignment against meta.json, and writes
 * public/data/translation-ru.json.
 */
import { readFile, writeFile } from 'node:fs/promises';
import { join } from 'node:path';

interface SurahMeta {
  id: number;
  nameRu: string;
  versesCount: number;
}

interface MetaData {
  surahs: SurahMeta[];
}

const OUT_PATH = join(process.cwd(), 'public', 'data', 'translation-ru.json');
const META_PATH = join(process.cwd(), 'public', 'data', 'meta.json');

function cleanText(raw: string): string {
  // Strip any inline HTML/footnote tags if present, normalize whitespace
  return raw
    .replace(/<[^>]*>/g, '')
    .replace(/\s+/g, ' ')
    .trim();
}

async function main() {
  const meta: MetaData = JSON.parse(await readFile(META_PATH, 'utf8'));

  const orderedKeys: string[] = [];
  for (const s of meta.surahs) {
    for (let a = 1; a <= s.versesCount; a++) {
      orderedKeys.push(`${s.id}:${a}`);
    }
  }
  console.log(`Expected total ayahs: ${orderedKeys.length}`);

  const allVerses: string[] = [];
  for (let juz = 1; juz <= 30; juz++) {
    const url = `https://koran.center/juz/juz-${juz}.kuliev.json`;
    const res = await fetch(url, {
      headers: { 'User-Agent': 'Mozilla/5.0 (Linux; Mushaf Reader)' },
    });
    if (!res.ok) {
      throw new Error(`Failed to fetch ${url}: HTTP ${res.status}`);
    }
    const arr = (await res.json()) as unknown;
    if (!Array.isArray(arr)) {
      throw new Error(`Unexpected JSON structure in juz-${juz}`);
    }
    for (const item of arr) {
      allVerses.push(cleanText(String(item)));
    }
  }

  console.log(`Fetched total ayahs from 30 juz files: ${allVerses.length}`);
  if (allVerses.length !== orderedKeys.length) {
    throw new Error(
      `Ayah count mismatch: fetched ${allVerses.length}, expected ${orderedKeys.length}`
    );
  }

  const out: Record<string, string> = {};
  let emptyCount = 0;
  for (let i = 0; i < orderedKeys.length; i++) {
    out[orderedKeys[i]] = allVerses[i];
    if (!allVerses[i]) emptyCount++;
  }

  if (emptyCount > 0) {
    throw new Error(`Found ${emptyCount} empty translation entries!`);
  }

  // Spot-check alignment at key milestones across the Mushaf
  const checks = ['1:1', '2:1', '2:255', '3:1', '18:1', '36:1', '67:1', '112:1', '114:6'];
  for (const k of checks) {
    console.log(`  ${k} => ${out[k].slice(0, 95)}`);
  }

  await writeFile(OUT_PATH, JSON.stringify(out), 'utf8');
  console.log(`Wrote ${Object.keys(out).length} ayahs to ${OUT_PATH}`);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
