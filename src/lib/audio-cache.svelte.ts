import { getAudioUrlByKey, RECITER_LIST, RECITERS, type ReciterId } from './audio-url';
import type { MetaData } from './types';

const DB_NAME = 'mushaf-audio-v2';
const DB_VERSION = 1;

let dbPromise: Promise<IDBDatabase> | null = null;

function openDb(): Promise<IDBDatabase> {
  if (dbPromise) return dbPromise;
  dbPromise = new Promise((resolve, reject) => {
    if (typeof indexedDB === 'undefined') {
      reject(new Error('IndexedDB unavailable'));
      return;
    }
    const req = indexedDB.open(DB_NAME, DB_VERSION);
    req.onupgradeneeded = () => {
      const db = req.result;
      for (const r of RECITER_LIST) {
        if (!db.objectStoreNames.contains(r.storeName)) {
          db.createObjectStore(r.storeName);
        }
      }
    };
    req.onsuccess = () => {
      const db = req.result;
      db.onversionchange = () => {
        db.close();
        dbPromise = null;
      };
      resolve(db);
    };
    req.onerror = () => {
      dbPromise = null;
      reject(req.error ?? new Error('Failed to open audio cache DB'));
    };
    req.onblocked = () => {
      dbPromise = null;
      reject(new Error('Audio cache DB blocked'));
    };
  });
  return dbPromise;
}

function storeFor(reciter: ReciterId): string {
  return RECITERS[reciter].storeName;
}

export function formatBytesRu(bytes: number): string {
  if (bytes <= 0) return '0 МБ';
  if (bytes < 1024 * 1024) {
    return `${Math.max(1, Math.round(bytes / 1024))} КБ`;
  }
  if (bytes < 1024 * 1024 * 1024) {
    const mb = bytes / (1024 * 1024);
    return `${mb < 10 ? mb.toFixed(1) : Math.round(mb)} МБ`;
  }
  return `${(bytes / (1024 * 1024 * 1024)).toFixed(2)} ГБ`;
}

export async function getCachedAyahAudio(reciter: ReciterId, key: string): Promise<ArrayBuffer | null> {
  try {
    const db = await openDb();
    return await new Promise((resolve, reject) => {
      const tx = db.transaction(storeFor(reciter), 'readonly');
      const req = tx.objectStore(storeFor(reciter)).get(key);
      req.onsuccess = () => resolve((req.result as ArrayBuffer | undefined) ?? null);
      req.onerror = () => reject(req.error);
    });
  } catch {
    return null;
  }
}

export async function putCachedAyahAudio(
  reciter: ReciterId,
  key: string,
  data: ArrayBuffer
): Promise<void> {
  try {
    const db = await openDb();
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(storeFor(reciter), 'readwrite');
      tx.objectStore(storeFor(reciter)).put(data, key);
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
  } catch {
    // Ignore quota or storage errors
  }
}

export async function getCachedAudioKeys(reciter: ReciterId): Promise<Set<string>> {
  try {
    const db = await openDb();
    return await new Promise((resolve, reject) => {
      const tx = db.transaction(storeFor(reciter), 'readonly');
      const req = tx.objectStore(storeFor(reciter)).getAllKeys();
      req.onsuccess = () => resolve(new Set((req.result as string[]) ?? []));
      req.onerror = () => reject(req.error);
    });
  } catch {
    return new Set();
  }
}

export async function getCachedAudioStats(
  reciter: ReciterId
): Promise<{ count: number; bytes: number }> {
  try {
    const db = await openDb();
    return await new Promise((resolve, reject) => {
      const tx = db.transaction(storeFor(reciter), 'readonly');
      const store = tx.objectStore(storeFor(reciter));
      let count = 0;
      let bytes = 0;
      const req = store.openCursor();
      req.onsuccess = () => {
        const cursor = req.result;
        if (!cursor) {
          resolve({ count, bytes });
          return;
        }
        count += 1;
        const val = cursor.value as ArrayBuffer | undefined;
        if (val && typeof val.byteLength === 'number') {
          bytes += val.byteLength;
        }
        cursor.continue();
      };
      req.onerror = () => reject(req.error);
    });
  } catch {
    return { count: 0, bytes: 0 };
  }
}

export async function clearCachedAudio(reciter: ReciterId): Promise<void> {
  try {
    const db = await openDb();
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(storeFor(reciter), 'readwrite');
      tx.objectStore(storeFor(reciter)).clear();
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
  } catch {
    // Ignore
  }
}

export const TOTAL_QURAN_AYAHS = 6236;

export function buildAllAudioKeys(meta: MetaData): string[] {
  const list: string[] = [];
  for (const surah of meta.surahs) {
    for (let a = 1; a <= surah.versesCount; a++) {
      list.push(`${surah.id}:${a}`);
    }
  }
  return list;
}

class OfflineAudioDownloader {
  reciter = $state<ReciterId>('ayyoub');
  downloading = $state(false);
  downloadedCount = $state(0);
  downloadedBytes = $state(0);
  totalCount = $state(TOTAL_QURAN_AYAHS);
  error = $state<string | null>(null);
  initialized = $state(false);

  private abortCtrl: AbortController | null = null;
  private refreshSeq = 0;

  async refreshStats(reciter: ReciterId = this.reciter): Promise<void> {
    this.reciter = reciter;
    const seq = ++this.refreshSeq;
    const stats = await getCachedAudioStats(reciter);
    if (seq !== this.refreshSeq) return;
    this.downloadedCount = stats.count;
    this.downloadedBytes = stats.bytes;
    this.initialized = true;
  }

  noteSingleCached(reciter: ReciterId, byteLength: number): void {
    if (reciter !== this.reciter || this.downloading) return;
    this.downloadedCount += 1;
    this.downloadedBytes += byteLength;
  }

  async startAll(meta: MetaData, reciter: ReciterId): Promise<void> {
    if (this.downloading) return;
    this.reciter = reciter;
    this.downloading = true;
    this.error = null;

    const ctrl = new AbortController();
    this.abortCtrl = ctrl;

    try {
      const all = buildAllAudioKeys(meta);
      this.totalCount = all.length;
      const [existing, stats] = await Promise.all([
        getCachedAudioKeys(reciter),
        getCachedAudioStats(reciter),
      ]);
      this.downloadedCount = stats.count;
      this.downloadedBytes = stats.bytes;

      const missing = all.filter((key) => !existing.has(key));
      if (missing.length === 0) {
        this.downloading = false;
        return;
      }

      let cursor = 0;
      let failed = 0;
      const CONCURRENCY = 6;

      const worker = async () => {
        while (!ctrl.signal.aborted) {
          const idx = cursor++;
          if (idx >= missing.length) break;
          const key = missing[idx];
          const url = getAudioUrlByKey(key, reciter);
          let ok = false;
          for (let attempt = 0; attempt < 2 && !ctrl.signal.aborted; attempt++) {
            try {
              const res = await fetch(url, { signal: ctrl.signal });
              if (!res.ok) throw new Error(`HTTP ${res.status}`);
              const buf = await res.arrayBuffer();
              if (buf.byteLength > 100) {
                await putCachedAyahAudio(reciter, key, buf);
                this.downloadedCount += 1;
                this.downloadedBytes += buf.byteLength;
                ok = true;
                break;
              }
            } catch {
              if (ctrl.signal.aborted) return;
            }
          }
          if (!ok && !ctrl.signal.aborted) {
            failed += 1;
          }
        }
      };

      await Promise.all(Array.from({ length: CONCURRENCY }, () => worker()));

      if (!ctrl.signal.aborted && failed > 0) {
        this.error = `Не удалось скачать ${failed} аятов — нажмите снова`;
      }
    } catch {
      if (!ctrl.signal.aborted) {
        this.error = 'Ошибка загрузки — проверьте сеть';
      }
    } finally {
      if (this.abortCtrl === ctrl) {
        this.abortCtrl = null;
      }
      this.downloading = false;
    }
  }

  pause(): void {
    this.abortCtrl?.abort();
    this.abortCtrl = null;
    this.downloading = false;
  }

  async clear(reciter: ReciterId = this.reciter): Promise<void> {
    this.pause();
    await clearCachedAudio(reciter);
    if (reciter === this.reciter) {
      this.downloadedCount = 0;
      this.downloadedBytes = 0;
    }
    this.error = null;
  }

  get isComplete(): boolean {
    return this.downloadedCount >= this.totalCount && this.totalCount > 0;
  }

  get percent(): number {
    if (this.totalCount <= 0) return 0;
    return Math.min(100, Math.round((this.downloadedCount / this.totalCount) * 100));
  }

  get formattedSize(): string {
    return formatBytesRu(this.downloadedBytes);
  }
}

export const offlineAudio = new OfflineAudioDownloader();
