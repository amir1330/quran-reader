export interface Surah {
  id: number;
  nameAr: string;
  nameEn: string;
  nameRu: string;
  meaningRu: string;
  versesCount: number;
  revelationPlace: 'makkah' | 'madinah';
  bismillahPre: boolean;
  pages: [number, number];
}

export interface Juz {
  id: number;
  startPage: number;
  firstVerseKey: string;
  surahId: number;
  surahNameRu: string;
}

export interface Hizb {
  id: number;
  juz: number;
  startPage: number;
  firstVerseKey: string;
  surahId: number;
  surahNameRu: string;
}

export interface MetaData {
  surahs: Surah[];
  juzs: Juz[];
  hizbs: Hizb[];
}

export interface PageVerse {
  s: number;
  a: number;
  j: number;
  h: number;
  t: string;
}

export type ThemeMode = 'auto' | 'light' | 'dark';
export type SidebarTab = 'surahs' | 'juzs' | 'hizbs' | 'favorites';

export interface ActiveAyah {
  s: number;
  a: number;
  text: string;
  page: number;
}

import type { ReciterId } from './audio-url';

export interface PersistedReaderState {
  page: number;
  theme: ThemeMode;
  useDmsColors: boolean;
  zoom: number;
  modalFontScale: number;
  favorites: string[];
  showTranslation: boolean;
  showTafsir: boolean;
  reciter?: ReciterId;
}
