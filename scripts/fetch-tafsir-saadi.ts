/**
 * Downloads Russian Tafsir As-Saadi (Quran.com API v4 resource 170)
 * for all 114 surahs into public/data/tafsir-saadi-ru.json.
 */
import { mkdir, writeFile } from 'node:fs/promises';
import { join } from 'node:path';

const API = 'https://api.quran.com/api/v4/tafsirs/170/by_chapter';
const OUT_PATH = join(process.cwd(), 'public', 'data', 'tafsir-saadi-ru.json');

function cleanText(html: string): string {
  return html
    .replace(/<br\s*\/?>/gi, '\n')
    .replace(/<\/p>/gi, '\n\n')
    .replace(/<[^>]+>/g, '')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
}

async function fetchChapter(chapterId: number): Promise<Array<[string, string]>> {
  const entries: Array<[string, string]> = [];
  let page = 1;
  while (true) {
    let data: any;
    for (let attempt = 1; attempt <= 5; attempt++) {
      try {
        const res = await fetch(`${API}/${chapterId}?per_page=50&page=${page}`);
        if (!res.ok) throw new Error(`HTTP ${res.status} for chapter ${chapterId} p${page}`);
        data = await res.json();
        break;
      } catch (err) {
        if (attempt === 5) throw err;
        await new Promise((r) => setTimeout(r, attempt * 600));
      }
    }
    for (const item of data.tafsirs ?? []) {
      if (item.verse_key && item.text) {
        entries.push([item.verse_key, cleanText(item.text)]);
      }
    }
    if (!data.pagination?.next_page) break;
    page = data.pagination.next_page;
  }
  return entries;
}

async function main() {
  await mkdir(join(process.cwd(), 'public', 'data'), { recursive: true });
  const map: Record<string, string> = {};
  const BATCH = 12;

  for (let start = 1; start <= 114; start += BATCH) {
    const end = Math.min(114, start + BATCH - 1);
    const ids = Array.from({ length: end - start + 1 }, (_, i) => start + i);
    const results = await Promise.all(ids.map((id) => fetchChapter(id)));
    for (const list of results) {
      for (const [k, v] of list) map[k] = v;
    }
    console.log(`  tafsir chapters ${start}..${end} done`);
  }

  await writeFile(OUT_PATH, JSON.stringify(map));
  console.log(`Saved ${Object.keys(map).length} As-Saadi tafsir entries to ${OUT_PATH}`);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
