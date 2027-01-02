import { getCachedAyahAudio, offlineAudio, putCachedAyahAudio } from './audio-cache.svelte';
import {
  BISMILLAH_KEY,
  getAudioUrlByKey,
  isBundledAudioKey,
  ISTIADHA_KEY,
  RECITERS,
} from './audio-url';
import { reader } from './state.svelte';
import type { MetaData } from './types';

export type RepeatMode = 'off' | 'ayah' | 'surah';

export type PlaybackScope =
  | { kind: 'all' }
  | { kind: 'juz'; id: number }
  | { kind: 'hizb'; id: number };

export interface FlatAyah {
  key: string;
  s: number;
  a: number;
  j: number;
  h: number;
  text: string;
  page: number;
}

class AudioPlayerStore {
  active = $state(false);
  playing = $state(false);
  loading = $state(false);
  error = $state<string | null>(null);
  repeatMode = $state<RepeatMode>('off');
  scope = $state<PlaybackScope>({ kind: 'all' });
  scopePos = $state(0);
  scopeTotal = $state(0);
  current = $state<{
    s: number;
    a: number;
    page: number;
    surahName: string;
    surahVerses: number;
  } | null>(null);
  progress = $state(0);

  // Prefix audio queue (e.g. Istiadha and/or Bismillah played seamlessly before ayah 1)
  private prefixQueue: string[] = [];
  private inPrefix = false;
  private scopeStartIdx = 0;
  private scopeEndIdx = -1;

  // Progress (0..1 across current surah, or across active Juz/Hizb when playing a Juz/Hizb)
  get surahProgress(): number {
    if (!this.current) return 0;
    if (this.scope.kind !== 'all' && this.scopeTotal > 0) {
      return Math.max(0, Math.min(1, (this.scopePos - 1 + this.progress) / this.scopeTotal));
    }
    if (this.current.surahVerses <= 0) return 0;
    return Math.max(
      0,
      Math.min(1, (this.current.a - 1 + this.progress) / this.current.surahVerses)
    );
  }

  private ctx: AudioContext | null = null;
  private source: AudioBufferSourceNode | null = null;
  private currentBuffer: AudioBuffer | null = null;
  private startedAtCtxTime = 0;
  private pausedOffset = 0;
  private progressTimer: ReturnType<typeof setInterval> | null = null;
  private playToken = 0;

  private flatList: FlatAyah[] = [];
  private metaRef: MetaData | null = null;
  private currentIndex = -1;

  // Small LRU cache of decoded AudioBuffers (current + preloaded neighbors -> instant gapless transitions)
  private bufferCache = new Map<string, AudioBuffer>();
  private inflightLoads = new Map<string, Promise<AudioBuffer>>();
  private wasmDecoderPromise: Promise<{ decode: (data: Uint8Array) => Promise<{ channelData: Float32Array[]; sampleRate: number }> }> | null = null;

  private ensureContext(): AudioContext | null {
    if (typeof window === 'undefined') return null;
    if (!this.ctx) {
      const Ctx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (!Ctx) return null;
      this.ctx = new Ctx();
    }
    if (this.ctx.state === 'suspended') {
      void this.ctx.resume().catch(() => {});
    }
    return this.ctx;
  }

  private async decodeMp3(ctx: AudioContext, rawBytes: ArrayBuffer): Promise<AudioBuffer> {
    if (!this.wasmDecoderPromise) {
      this.wasmDecoderPromise = import('mpg123-decoder').then(async ({ MPEGDecoder }) => {
        const dec = new MPEGDecoder();
        await dec.ready;
        return {
          decode: async (data: Uint8Array) => {
            await dec.reset();
            const res = dec.decode(data);
            return { channelData: res.channelData, sampleRate: res.sampleRate };
          },
        };
      });
    }

    const decoder = await this.wasmDecoderPromise;
    const { channelData, sampleRate } = await decoder.decode(new Uint8Array(rawBytes));
    if (!channelData.length || channelData[0].length === 0) {
      throw new Error('Empty audio buffer');
    }
    const audioBuf = ctx.createBuffer(channelData.length, channelData[0].length, sampleRate);
    for (let ch = 0; ch < channelData.length; ch++) {
      audioBuf.copyToChannel(new Float32Array(channelData[ch]), ch);
    }
    return audioBuf;
  }

  private loadBufferByKey(key: string): Promise<AudioBuffer> {
    const reciter = reader.reciter;
    const cacheKey = `${reciter}:${key}`;
    const cached = this.bufferCache.get(cacheKey);
    if (cached) return Promise.resolve(cached);

    const existing = this.inflightLoads.get(cacheKey);
    if (existing) return existing;

    const ctx = this.ensureContext();
    if (!ctx) return Promise.reject(new Error('AudioContext unavailable'));

    const url = getAudioUrlByKey(key, reciter);
    const bundled = isBundledAudioKey(key);
    const p = (async () => {
      let bytes = bundled ? null : await getCachedAyahAudio(reciter, key);
      if (!bytes) {
        const res = await fetch(url);
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        bytes = await res.arrayBuffer();
        if (!bundled) {
          const byteLen = bytes.byteLength;
          void putCachedAyahAudio(reciter, key, bytes.slice(0)).then(() => {
            if (offlineAudio.initialized) {
              offlineAudio.noteSingleCached(reciter, byteLen);
            }
          });
        }
      }
      const buf = await this.decodeMp3(ctx, bytes);
      this.bufferCache.set(cacheKey, buf);
      if (this.bufferCache.size > 8) {
        const oldest = this.bufferCache.keys().next().value;
        if (oldest) this.bufferCache.delete(oldest);
      }
      this.inflightLoads.delete(cacheKey);
      return buf;
    })().catch((err) => {
      this.inflightLoads.delete(cacheKey);
      throw err;
    });

    this.inflightLoads.set(cacheKey, p);
    return p;
  }

  private stopSourceOnly(): void {
    if (this.progressTimer) {
      clearInterval(this.progressTimer);
      this.progressTimer = null;
    }
    if (this.source) {
      this.source.onended = null;
      try {
        this.source.stop();
      } catch {
        // Ignore if already stopped
      }
      this.source.disconnect();
      this.source = null;
    }
  }

  private startProgressLoop(): void {
    if (this.progressTimer) clearInterval(this.progressTimer);
    const update = () => {
      if (!this.playing || !this.ctx || !this.currentBuffer) return;
      const elapsed = this.ctx.currentTime - this.startedAtCtxTime;
      const dur = this.currentBuffer.duration;
      if (dur > 0) {
        this.progress = Math.max(0, Math.min(1, elapsed / dur));
      }
    };
    update();
    this.progressTimer = setInterval(update, 250);
  }

  private startBufferAt(buf: AudioBuffer, offsetSec: number, token: number): void {
    const ctx = this.ensureContext();
    if (!ctx || token !== this.playToken || !this.active) return;

    this.stopSourceOnly();
    const src = ctx.createBufferSource();
    src.buffer = buf;
    src.connect(ctx.destination);

    const clampedOffset = Math.max(0, Math.min(buf.duration - 0.01, offsetSec));
    this.currentBuffer = buf;
    this.pausedOffset = clampedOffset;
    this.startedAtCtxTime = ctx.currentTime - clampedOffset;
    this.source = src;
    this.playing = true;
    this.loading = false;
    this.error = null;

    src.onended = () => {
      if (token !== this.playToken || !this.playing) return;
      this.playing = false;
      this.source = null;
      if (this.progressTimer) {
        clearInterval(this.progressTimer);
        this.progressTimer = null;
      }
      this.onTrackEnded();
    };

    src.start(0, clampedOffset);
    this.startProgressLoop();
    this.syncMediaSessionState();
  }

  private getSurahLabel(surahId: number): string {
    const s = this.metaRef?.surahs[surahId - 1];
    return s?.meaningRu || s?.nameRu || `Сура ${surahId}`;
  }

  private preloadNext(): void {
    const nextIdx = this.currentIndex + 1;
    if (this.scope.kind !== 'all' && nextIdx > this.scopeEndIdx) return;
    const nextItem = this.flatList[nextIdx];
    if (!nextItem) return;
    if (nextItem.a === 1 && this.metaRef?.surahs[nextItem.s - 1]?.bismillahPre) {
      void this.loadBufferByKey(BISMILLAH_KEY).catch(() => {});
    }
    void this.loadBufferByKey(nextItem.key).catch(() => {});
  }

  private syncMediaSession(): void {
    if (typeof navigator === 'undefined' || !('mediaSession' in navigator) || !this.current) return;
    try {
      navigator.mediaSession.metadata = new MediaMetadata({
        title: `${this.current.surahName} · аят ${this.current.a}`,
        artist: RECITERS[reader.reciter].nameRu,
        album: 'Мусхаф',
      });
      navigator.mediaSession.setActionHandler('play', () => this.resume());
      navigator.mediaSession.setActionHandler('pause', () => this.pause());
      navigator.mediaSession.setActionHandler('previoustrack', () => this.prev());
      navigator.mediaSession.setActionHandler('nexttrack', () => this.next());
      navigator.mediaSession.setActionHandler('stop', () => this.stop());
    } catch {
      // Ignore
    }
  }

  private syncMediaSessionState(): void {
    if (typeof navigator === 'undefined' || !('mediaSession' in navigator)) return;
    try {
      navigator.mediaSession.playbackState = this.active
        ? this.playing
          ? 'playing'
          : 'paused'
        : 'none';
    } catch {
      // Ignore
    }
  }

  private playIndex(
    idx: number,
    opts: { withIstiadha?: boolean; withBismillah?: boolean; forceJump?: boolean; prevPage?: number } = {}
  ): void {
    const item = this.flatList[idx];
    if (!item) return;

    this.ensureContext();

    const token = ++this.playToken;
    this.stopSourceOnly();
    this.currentIndex = idx;
    this.currentBuffer = null;
    this.pausedOffset = 0;
    this.active = true;
    this.playing = false;
    this.loading = true;
    this.error = null;
    this.progress = 0;
    const surahMeta = this.metaRef?.surahs[item.s - 1];
    this.current = {
      s: item.s,
      a: item.a,
      page: item.page,
      surahName: this.getSurahLabel(item.s),
      surahVerses: surahMeta?.versesCount ?? 1,
    };
    if (this.scope.kind !== 'all') {
      this.scopePos = Math.max(1, idx - this.scopeStartIdx + 1);
      this.scopeTotal = Math.max(1, this.scopeEndIdx - this.scopeStartIdx + 1);
    } else {
      this.scopePos = 0;
      this.scopeTotal = 0;
    }

    // Jump to the recited page on explicit user play/seek, or auto-turn ONLY when the
    // recitation advances to a new page while the user is still following along (never yank back!).
    const shouldFollowPage =
      opts.forceJump ||
      (opts.prevPage !== undefined &&
        item.page !== opts.prevPage &&
        Math.abs(reader.page - opts.prevPage) <= 1);
    if (shouldFollowPage && item.page !== reader.page) {
      reader.goToPage(item.page);
    }

    // If the Ayah modal is open, keep it synced to the currently recited ayah
    if (reader.activeAyah) {
      reader.activeAyah = {
        s: item.s,
        a: item.a,
        text: item.text,
        page: item.page,
      };
      reader.selectedAyahKey = `${item.s}:${item.a}`;
    } else if (reader.selectedAyahKey) {
      reader.selectedAyahKey = `${item.s}:${item.a}`;
    }

    this.syncMediaSession();

    // Build prefix queue (Istiadha and/or Bismillah before ayah 1)
    const prefixes: string[] = [];
    if (opts.withIstiadha) {
      prefixes.push(ISTIADHA_KEY);
    }
    if (opts.withBismillah && item.a === 1 && surahMeta?.bismillahPre) {
      prefixes.push(BISMILLAH_KEY);
    }
    this.prefixQueue = prefixes;

    if (this.prefixQueue.length > 0) {
      this.inPrefix = true;
      const firstPrefix = this.prefixQueue.shift()!;
      // Preload remaining prefix + actual ayah while prefix plays
      for (const pk of this.prefixQueue) {
        void this.loadBufferByKey(pk).catch(() => {});
      }
      void this.loadBufferByKey(item.key).catch(() => {});
      this.loadBufferByKey(firstPrefix)
        .then((buf) => {
          if (token !== this.playToken || !this.active) return;
          this.startBufferAt(buf, 0, token);
        })
        .catch(() => {
          if (token !== this.playToken || !this.active) return;
          this.inPrefix = false;
          this.prefixQueue = [];
          this.playCurrentAyahBody(item.key, token);
        });
    } else {
      this.inPrefix = false;
      this.playCurrentAyahBody(item.key, token);
    }
  }

  private playCurrentAyahBody(key: string, token: number): void {
    this.loadBufferByKey(key)
      .then((buf) => {
        if (token !== this.playToken || !this.active) return;
        this.startBufferAt(buf, 0, token);
        this.preloadNext();
      })
      .catch(() => {
        if (token !== this.playToken || !this.active) return;
        this.loading = false;
        this.playing = false;
        this.error = 'Нет сети или аудио недоступно';
      });
  }

  private onTrackEnded(): void {
    if (!this.active) return;

    // Advance through Istiadha / Bismillah prefix queue before the ayah itself
    if (this.inPrefix) {
      const token = ++this.playToken;
      if (this.prefixQueue.length > 0) {
        const nextPrefix = this.prefixQueue.shift()!;
        this.loadBufferByKey(nextPrefix)
          .then((buf) => {
            if (token !== this.playToken || !this.active) return;
            this.startBufferAt(buf, 0, token);
          })
          .catch(() => {
            if (token !== this.playToken || !this.active) return;
            this.inPrefix = false;
            this.prefixQueue = [];
            const curItem = this.flatList[this.currentIndex];
            if (curItem) this.playCurrentAyahBody(curItem.key, token);
          });
      } else {
        this.inPrefix = false;
        const curItem = this.flatList[this.currentIndex];
        if (curItem) this.playCurrentAyahBody(curItem.key, token);
      }
      return;
    }

    if (this.repeatMode === 'ayah' && this.currentBuffer) {
      const token = ++this.playToken;
      this.progress = 0;
      this.startBufferAt(this.currentBuffer, 0, token);
      return;
    }

    const curItem = this.flatList[this.currentIndex];
    const nextIdx = this.currentIndex + 1;
    const nextItem = this.flatList[nextIdx];
    const prevPage = curItem?.page;

    if (this.scope.kind !== 'all') {
      if (nextIdx > this.scopeEndIdx || !nextItem) {
        if (this.repeatMode === 'surah') {
          const firstItem = this.flatList[this.scopeStartIdx];
          if (firstItem) {
            this.playIndex(this.scopeStartIdx, { withBismillah: firstItem.a === 1, prevPage });
            return;
          }
        }
        this.playing = false;
        this.progress = 1;
        this.syncMediaSessionState();
        return;
      }
      const enteringNewSurah = Boolean(curItem && nextItem.s !== curItem.s && nextItem.a === 1);
      this.playIndex(nextIdx, { withBismillah: enteringNewSurah, prevPage });
      return;
    }

    // Repeat current surah from ayah 1 (with Bismillah if applicable)
    if (this.repeatMode === 'surah' && curItem && (!nextItem || nextItem.s !== curItem.s)) {
      const firstOfSurah = this.flatList.findIndex((x) => x.s === curItem.s && x.a === 1);
      if (firstOfSurah >= 0) {
        this.playIndex(firstOfSurah, { withBismillah: true, prevPage });
        return;
      }
    }

    if (nextItem) {
      const enteringNewSurah = Boolean(curItem && nextItem.s !== curItem.s && nextItem.a === 1);
      this.playIndex(nextIdx, { withBismillah: enteringNewSurah, prevPage });
    } else {
      this.playing = false;
      this.progress = 1;
      this.syncMediaSessionState();
    }
  }

  playAyah(flat: FlatAyah[], meta: MetaData, s: number, a: number): void {
    this.flatList = flat;
    this.metaRef = meta;
    const key = `${s}:${a}`;
    const idx = flat.findIndex((x) => x.key === key);
    if (idx < 0) return;

    const wasInactive = !this.active;
    if (this.active && this.scope.kind === 'all' && this.current?.s === s && this.current?.a === a) {
      this.togglePlay();
      return;
    }
    this.scope = { kind: 'all' };
    this.scopeStartIdx = 0;
    this.scopeEndIdx = -1;
    this.playIndex(idx, {
      withIstiadha: wasInactive && a === 1,
      withBismillah: a === 1,
      forceJump: true,
    });
  }

  /**
   * Jumps the active player directly to (s, a) when the user steps ayahs via keyboard/modal,
   * preserving Juz/Hizb scope when inside bounds.
   */
  jumpToAyah(flat: FlatAyah[], meta: MetaData, s: number, a: number): void {
    if (!this.active) return;
    this.flatList = flat;
    this.metaRef = meta;
    const idx = flat.findIndex((x) => x.s === s && x.a === a);
    if (idx < 0) return;
    if (this.current?.s === s && this.current?.a === a) return;
    if (this.scope.kind !== 'all' && (idx < this.scopeStartIdx || idx > this.scopeEndIdx)) {
      this.scope = { kind: 'all' };
      this.scopeStartIdx = 0;
      this.scopeEndIdx = -1;
    }
    this.playIndex(idx, {
      withBismillah: a === 1 && s !== this.current?.s,
      forceJump: true,
    });
  }

  playSurah(flat: FlatAyah[], meta: MetaData, surahId: number): void {
    this.flatList = flat;
    this.metaRef = meta;
    const idx = flat.findIndex((x) => x.s === surahId && x.a === 1);
    if (idx < 0) return;

    const wasInactive = !this.active;
    if (this.active && this.scope.kind === 'all' && this.current?.s === surahId) {
      this.togglePlay();
      return;
    }
    this.scope = { kind: 'all' };
    this.scopeStartIdx = 0;
    this.scopeEndIdx = -1;
    this.playIndex(idx, {
      withIstiadha: wasInactive,
      withBismillah: true,
      forceJump: true,
    });
  }

  playJuz(flat: FlatAyah[], meta: MetaData, juzId: number): void {
    this.flatList = flat;
    this.metaRef = meta;
    if (this.active && this.scope.kind === 'juz' && this.scope.id === juzId) {
      this.togglePlay();
      return;
    }
    const startIdx = flat.findIndex((x) => x.j === juzId);
    if (startIdx < 0) return;
    let endIdx = startIdx;
    while (endIdx + 1 < flat.length && flat[endIdx + 1].j === juzId) {
      endIdx++;
    }
    const wasInactive = !this.active;
    this.scope = { kind: 'juz', id: juzId };
    this.scopeStartIdx = startIdx;
    this.scopeEndIdx = endIdx;
    const first = flat[startIdx];
    this.playIndex(startIdx, {
      withIstiadha: wasInactive,
      withBismillah: first.a === 1,
      forceJump: true,
    });
  }

  playHizb(flat: FlatAyah[], meta: MetaData, hizbId: number): void {
    this.flatList = flat;
    this.metaRef = meta;
    if (this.active && this.scope.kind === 'hizb' && this.scope.id === hizbId) {
      this.togglePlay();
      return;
    }
    const startIdx = flat.findIndex((x) => x.h === hizbId);
    if (startIdx < 0) return;
    let endIdx = startIdx;
    while (endIdx + 1 < flat.length && flat[endIdx + 1].h === hizbId) {
      endIdx++;
    }
    const wasInactive = !this.active;
    this.scope = { kind: 'hizb', id: hizbId };
    this.scopeStartIdx = startIdx;
    this.scopeEndIdx = endIdx;
    const first = flat[startIdx];
    this.playIndex(startIdx, {
      withIstiadha: wasInactive,
      withBismillah: first.a === 1,
      forceJump: true,
    });
  }

  playFromPage(flat: FlatAyah[], meta: MetaData, page: number): void {
    this.flatList = flat;
    this.metaRef = meta;
    if (this.active) {
      this.togglePlay();
      return;
    }
    const idx = flat.findIndex((x) => x.page === page);
    this.playIndex(idx >= 0 ? idx : 0);
  }

  pause(): void {
    if (!this.playing || !this.ctx || !this.currentBuffer) return;
    this.pausedOffset = Math.max(
      0,
      Math.min(this.currentBuffer.duration, this.ctx.currentTime - this.startedAtCtxTime)
    );
    this.playing = false;
    this.stopSourceOnly();
    this.syncMediaSessionState();
  }

  resume(): void {
    if (!this.active || this.playing) return;
    if (this.currentBuffer) {
      const token = ++this.playToken;
      const offset = this.pausedOffset >= this.currentBuffer.duration - 0.05 ? 0 : this.pausedOffset;
      this.startBufferAt(this.currentBuffer, offset, token);
    } else if (this.currentIndex >= 0) {
      this.playIndex(this.currentIndex);
    }
  }

  togglePlay(): void {
    if (!this.active) return;
    if (this.playing) this.pause();
    else this.resume();
  }

  next(): void {
    if (!this.active) return;
    const maxIdx = this.scope.kind !== 'all' ? this.scopeEndIdx : this.flatList.length - 1;
    if (this.currentIndex + 1 > maxIdx) return;
    this.playIndex(this.currentIndex + 1, { forceJump: true });
  }

  prev(): void {
    if (!this.active) return;
    const elapsed =
      this.playing && this.ctx
        ? this.ctx.currentTime - this.startedAtCtxTime
        : this.pausedOffset;
    if (elapsed > 3 && this.currentBuffer) {
      const token = ++this.playToken;
      this.progress = 0;
      this.startBufferAt(this.currentBuffer, 0, token);
      return;
    }
    const minIdx = this.scope.kind !== 'all' ? this.scopeStartIdx : 0;
    if (this.currentIndex > minIdx) {
      this.playIndex(this.currentIndex - 1, { forceJump: true });
    }
  }

  cycleRepeat(): void {
    this.repeatMode =
      this.repeatMode === 'off' ? 'ayah' : this.repeatMode === 'ayah' ? 'surah' : 'off';
  }

  seekSurah(ratio: number): void {
    if (!this.active || !this.current) return;
    const clamped = Math.max(0, Math.min(0.9999, ratio));
    if (this.scope.kind !== 'all' && this.scopeTotal > 0) {
      const targetIdx = Math.min(
        this.scopeEndIdx,
        this.scopeStartIdx + Math.floor(clamped * this.scopeTotal)
      );
      if (targetIdx >= this.scopeStartIdx && targetIdx <= this.scopeEndIdx) {
        this.playIndex(targetIdx, { forceJump: true });
      }
      return;
    }
    if (this.current.surahVerses <= 0) return;
    const targetAyah = Math.max(
      1,
      Math.min(this.current.surahVerses, Math.floor(clamped * this.current.surahVerses) + 1)
    );
    const key = `${this.current.s}:${targetAyah}`;
    const idx = this.flatList.findIndex((x) => x.key === key);
    if (idx >= 0) {
      this.playIndex(idx, { forceJump: true });
    }
  }

  onReciterChanged(): void {
    if (!this.active || this.currentIndex < 0) return;
    if (this.playing) {
      this.playIndex(this.currentIndex);
    } else {
      this.currentBuffer = null;
      this.pausedOffset = 0;
      this.progress = 0;
      this.syncMediaSession();
    }
  }

  stop(): void {
    this.playToken += 1;
    this.stopSourceOnly();
    this.currentBuffer = null;
    this.pausedOffset = 0;
    this.active = false;
    this.playing = false;
    this.loading = false;
    this.error = null;
    this.current = null;
    this.progress = 0;
    this.currentIndex = -1;
    this.scope = { kind: 'all' };
    this.scopeStartIdx = 0;
    this.scopeEndIdx = -1;
    this.scopePos = 0;
    this.scopeTotal = 0;
    this.syncMediaSessionState();
  }

  get currentKey(): string | null {
    return this.active && this.current ? `${this.current.s}:${this.current.a}` : null;
  }
}

export const audioPlayer = new AudioPlayerStore();
