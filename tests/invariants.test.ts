import { describe, expect, test } from 'bun:test';
import { existsSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';
import {
  BISMILLAH_KEY,
  getAudioUrlByKey,
  ISTIADHA_KEY,
  RECITER_LIST,
  RECITERS,
} from '../src/lib/audio-url';
import { lookupTafsirSaadi, toArabicIndic, type MushafPageOverlay } from '../src/lib/data';
import { SURAH_AR_HARAKAT } from '../src/lib/surah-ar';
import type { MetaData, PageVerse } from '../src/lib/types';

const ROOT = join(import.meta.dir, '..');
const PUBLIC = join(ROOT, 'public');

const meta = JSON.parse(readFileSync(join(PUBLIC, 'data/meta.json'), 'utf8')) as MetaData;
const pages = JSON.parse(readFileSync(join(PUBLIC, 'data/pages-uthmani.json'), 'utf8')) as PageVerse[][];
const tafsirJ29 = JSON.parse(readFileSync(join(PUBLIC, 'data/tafsir-juz/j29.json'), 'utf8')) as Record<string, string>;

describe('Mushaf data & 604 1:1 WebP pages', () => {
  test('has exact Quran structure (604 pages, 114 surahs, 30 juzs, 60 hizbs, 6236 ayahs)', () => {
    expect(pages.length).toBe(604);
    expect(meta.surahs.length).toBe(114);
    expect(meta.juzs.length).toBe(30);
    expect(meta.hizbs.length).toBe(60);
    expect(SURAH_AR_HARAKAT.length).toBe(114);

    const totalAyahs = pages.reduce((sum, p) => sum + p.length, 0);
    expect(totalAyahs).toBe(6236);
  });

  test('every 1:1 WebP page 001..604 exists and its per-Juz overlay matches pages-uthmani.json ayahs 1:1', () => {
    const byPage: Record<string, MushafPageOverlay> = {};
    for (let j = 1; j <= 30; j++) {
      const chunkPath = join(PUBLIC, 'data/overlays-juz', `j${j}.json`);
      expect(existsSync(chunkPath)).toBe(true);
      Object.assign(byPage, JSON.parse(readFileSync(chunkPath, 'utf8')));
    }
    expect(Object.keys(byPage).length).toBe(604);
    for (let p = 1; p <= 604; p++) {
      const webpPath = join(PUBLIC, 'mushaf-webp', `${String(p).padStart(3, '0')}.webp`);
      expect(existsSync(webpPath)).toBe(true);
      expect(statSync(webpPath).size).toBeGreaterThan(2_000);
      const hitKeys = new Set<string>();
      for (const [s, a] of byPage[String(p)][2]) {
        hitKeys.add(`${s}:${a}`);
      }
      const dataKeys = new Set(pages[p - 1].map((v) => `${v.s}:${v.a}`));
      expect(hitKeys).toEqual(dataKeys);
    }
  });

  test('opening-frame-1.webp and surah-header.webp ornament masks exist and are non-empty', () => {
    expect(existsSync(join(PUBLIC, 'mushaf-svg/opening-frame-1.webp'))).toBe(true);
    expect(statSync(join(PUBLIC, 'mushaf-svg/opening-frame-1.webp')).size).toBeGreaterThan(50_000);
    expect(existsSync(join(PUBLIC, 'mushaf-svg/surah-header.webp'))).toBe(true);
    expect(statSync(join(PUBLIC, 'mushaf-svg/surah-header.webp')).size).toBeGreaterThan(5_000);
  });
});

describe('Audio reciters & bundled clips', () => {
  test('every reciter has its own distinct non-empty Istiadha and Bismillah MP3', () => {
    const seenFiles = new Set<string>();
    for (const rec of RECITER_LIST) {
      for (const rel of [rec.istiadhaUrl, rec.bismillahUrl]) {
        expect(seenFiles.has(rel)).toBe(false);
        seenFiles.add(rel);
        const abs = join(PUBLIC, rel.replace(/^\//, ''));
        expect(existsSync(abs)).toBe(true);
        expect(statSync(abs).size).toBeGreaterThan(10_000);
      }
    }
  });

  test('getAudioUrlByKey resolves special clips and ayahs per reciter', () => {
    expect(getAudioUrlByKey(ISTIADHA_KEY, 'ayyoub')).toBe(RECITERS.ayyoub.istiadhaUrl);
    expect(getAudioUrlByKey(BISMILLAH_KEY, 'ayyoub')).toBe(RECITERS.ayyoub.bismillahUrl);
    expect(getAudioUrlByKey(ISTIADHA_KEY, 'husary')).toBe(RECITERS.husary.istiadhaUrl);
    expect(getAudioUrlByKey(BISMILLAH_KEY, 'husary')).toBe(RECITERS.husary.bismillahUrl);
    expect(getAudioUrlByKey('2:255', 'ayyoub')).toContain('Muhammad_Ayyoub_128kbps/002255.mp3');
    expect(getAudioUrlByKey('2:255', 'husary')).toContain('Husary_128kbps/002255.mp3');
  });
});

describe('Tafsir & helpers', () => {
  test('grouped tafsir shows only on the last ayah of a group, never duplicated earlier', () => {
    expect(lookupTafsirSaadi(tafsirJ29, 77, 20)).toBeNull();
    expect(lookupTafsirSaadi(tafsirJ29, 77, 21)).toBeNull();
    expect(lookupTafsirSaadi(tafsirJ29, 77, 22)?.text.length).toBeGreaterThan(20);
  });

  test('Arabic-Indic numeral conversion', () => {
    expect(toArabicIndic(1)).toBe('١');
    expect(toArabicIndic(604)).toBe('٦٠٤');
  });
});
