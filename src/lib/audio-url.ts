export type ReciterId = 'ayyoub' | 'husary';

export interface ReciterInfo {
  id: ReciterId;
  nameRu: string;
  baseUrl: string;
  storeName: string;
  istiadhaUrl: string;
  bismillahUrl: string;
  approxSize: string;
}

export const RECITERS: Record<ReciterId, ReciterInfo> = {
  ayyoub: {
    id: 'ayyoub',
    nameRu: 'Мухаммад Айюб',
    baseUrl: 'https://everyayah.com/data/Muhammad_Ayyoub_128kbps',
    storeName: 'ayyoub128',
    istiadhaUrl: '/audio/audhubillah.mp3',
    bismillahUrl: '/audio/bismillah.mp3',
    approxSize: '~1.4 ГБ',
  },
  husary: {
    id: 'husary',
    nameRu: 'Аль-Хусари',
    baseUrl: 'https://everyayah.com/data/Husary_128kbps',
    storeName: 'husary128',
    istiadhaUrl: '/audio/husary-audhubillah.mp3',
    bismillahUrl: '/audio/husary-bismillah.mp3',
    approxSize: '~1.7 ГБ',
  },
};

export const RECITER_LIST: ReciterInfo[] = [RECITERS.ayyoub, RECITERS.husary];

function pad3(n: number): string {
  return String(n).padStart(3, '0');
}

export const ISTIADHA_KEY = 'special:audhubillah';
export const BISMILLAH_KEY = 'special:bismillah';

export function isBundledAudioKey(key: string): boolean {
  return key === ISTIADHA_KEY || key === BISMILLAH_KEY;
}

export function getAyahAudioUrl(surah: number, ayah: number, reciter: ReciterId = 'ayyoub'): string {
  return `${RECITERS[reciter].baseUrl}/${pad3(surah)}${pad3(ayah)}.mp3`;
}

export function getAudioUrlByKey(key: string, reciter: ReciterId = 'ayyoub'): string {
  const info = RECITERS[reciter];
  if (key === ISTIADHA_KEY) return info.istiadhaUrl;
  if (key === BISMILLAH_KEY) return info.bismillahUrl;
  const [s, a] = key.split(':').map(Number);
  return getAyahAudioUrl(s, a, reciter);
}
