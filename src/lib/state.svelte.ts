import { invoke } from '@tauri-apps/api/core';
import type { ReciterId } from './audio-url';
import {
  applyDmsCssVars,
  clearDmsCssVars,
  parseDmsTheme,
  type DmsThemeFile,
} from './dms-theme';
import type { ActiveAyah, PersistedReaderState, SidebarTab, ThemeMode } from './types';

const LS_KEY = 'mushaf-reader-state-v4';

interface AndroidThemeBridge {
  getMaterialYouJson?: () => string;
  setSystemBars?: (bgHex: string, isDark: boolean) => void;
}

declare global {
  interface Window {
    AndroidTheme?: AndroidThemeBridge;
    __onAndroidThemeUpdate?: (raw: string) => void;
  }
}

export function isPhoneDevice(): boolean {
  if (typeof window === 'undefined') return false;
  return Boolean(window.AndroidTheme) || /Android|iPhone|iPod|Mobile/i.test(navigator.userAgent);
}

function isTauri(): boolean {
  return typeof window !== 'undefined' && '__TAURI_INTERNALS__' in window;
}

class ReaderStore {
  page = $state(1);
  theme = $state<ThemeMode>('auto');
  useDmsColors = $state(true);
  dmsTheme = $state<DmsThemeFile | null>(null);
  zoom = $state(1);
  modalFontScale = $state(1);
  sidebarOpen = $state(false);
  sidebarTab = $state<SidebarTab>('surahs');
  settingsOpen = $state(false);
  favorites = $state<string[]>([]);
  showTranslation = $state(true);
  showTafsir = $state(true);
  reciter = $state<ReciterId>('ayyoub');
  activeAyah = $state<ActiveAyah | null>(null);
  selectedAyahKey = $state<string | null>(null);
  hoveredAyahKey = $state<string | null>(null);
  paletteOpen = $state(false);
  toast = $state<string | null>(null);

  private saveTimer: ReturnType<typeof setTimeout> | null = null;
  private toastTimer: ReturnType<typeof setTimeout> | null = null;

  async init(): Promise<void> {
    let raw: string | null = null;
    try {
      if (isTauri()) {
        raw = await invoke<string | null>('load_reader_state');
      } else {
        raw = localStorage.getItem(LS_KEY);
      }
    } catch {
      raw = localStorage.getItem(LS_KEY);
    }

    if (raw) {
      try {
        const parsed = JSON.parse(raw) as Partial<PersistedReaderState>;
        if (typeof parsed.page === 'number' && parsed.page >= 1 && parsed.page <= 604) {
          this.page = parsed.page;
        }
        if (parsed.theme === 'auto' || parsed.theme === 'light' || parsed.theme === 'dark') {
          this.theme = parsed.theme;
        }
        if (typeof parsed.useDmsColors === 'boolean') {
          this.useDmsColors = parsed.useDmsColors;
        }
        if (typeof parsed.zoom === 'number' && parsed.zoom >= 0.7 && parsed.zoom <= 2.5) {
          this.zoom = isPhoneDevice() ? 1 : Math.max(1, parsed.zoom);
        }
        if (typeof parsed.modalFontScale === 'number' && parsed.modalFontScale >= 0.75 && parsed.modalFontScale <= 1.6) {
          this.modalFontScale = parsed.modalFontScale;
        }
        if (Array.isArray(parsed.favorites)) {
          this.favorites = parsed.favorites.filter((x) => typeof x === 'string');
        }
        if (typeof parsed.showTranslation === 'boolean') {
          this.showTranslation = parsed.showTranslation;
        }
        if (typeof parsed.showTafsir === 'boolean') {
          this.showTafsir = parsed.showTafsir;
        }
        if (parsed.reciter === 'ayyoub' || parsed.reciter === 'husary') {
          this.reciter = parsed.reciter;
        }
      } catch {
        // ignore
      }
    }

    // Load dynamic colors: Android Material You on Android, or DMS on Linux
    if (typeof window !== 'undefined' && window.AndroidTheme?.getMaterialYouJson) {
      try {
        const androidRaw = window.AndroidTheme.getMaterialYouJson();
        if (androidRaw) {
          this.dmsTheme = parseDmsTheme(androidRaw);
        }
        window.__onAndroidThemeUpdate = (nextRaw: string) => {
          this.updateDmsFromRaw(nextRaw);
        };
      } catch {
        // ignore
      }
    } else if (isTauri()) {
      try {
        const dmsRaw = await invoke<string | null>('read_dms_colors');
        if (dmsRaw) {
          this.dmsTheme = parseDmsTheme(dmsRaw);
        }
      } catch {
        // ignore if DMS is not installed
      }
    }

    this.applyTheme();
  }

  updateDmsFromRaw(raw: string): void {
    const parsed = parseDmsTheme(raw);
    if (parsed) {
      this.dmsTheme = parsed;
      this.applyTheme();
    }
  }

  private scheduleSave(): void {
    if (this.saveTimer) clearTimeout(this.saveTimer);
    this.saveTimer = setTimeout(() => {
      const payload: PersistedReaderState = {
        page: this.page,
        theme: this.theme,
        useDmsColors: this.useDmsColors,
        zoom: this.zoom,
        modalFontScale: this.modalFontScale,
        favorites: [...this.favorites],
        showTranslation: this.showTranslation,
        showTafsir: this.showTafsir,
        reciter: this.reciter,
      };
      const json = JSON.stringify(payload);
      try {
        localStorage.setItem(LS_KEY, json);
      } catch {
        // ignore
      }
      if (isTauri()) {
        invoke('save_reader_state', { json }).catch(() => {});
      }
    }, 200);
  }

  get resolvedTheme(): 'light' | 'dark' {
    if (this.theme === 'light' || this.theme === 'dark') return this.theme;
    if (this.dmsTheme?.mode === 'light' || this.dmsTheme?.mode === 'dark') {
      return this.dmsTheme.mode;
    }
    if (typeof window !== 'undefined' && window.matchMedia?.('(prefers-color-scheme: dark)').matches) {
      return 'dark';
    }
    return 'light';
  }

  applyTheme(): void {
    if (typeof document === 'undefined') return;
    const mode = this.resolvedTheme;
    document.documentElement.dataset.theme = mode;
    if (this.useDmsColors && this.dmsTheme) {
      applyDmsCssVars(this.dmsTheme, mode);
    } else {
      clearDmsCssVars();
    }
    if (typeof window !== 'undefined' && window.AndroidTheme?.setSystemBars) {
      const surfaceHex = getComputedStyle(document.documentElement)
        .getPropertyValue('--surface')
        .trim();
      if (surfaceHex.startsWith('#')) {
        try {
          window.AndroidTheme.setSystemBars(surfaceHex, mode === 'dark');
        } catch {
          // ignore
        }
      }
    }
  }

  toggleDmsColors(): void {
    this.useDmsColors = !this.useDmsColors;
    this.applyTheme();
    this.scheduleSave();
  }

  goToPage(target: number): void {
    const clamped = Math.max(1, Math.min(604, Math.round(target)));
    if (clamped !== this.page) {
      this.page = clamped;
      this.scheduleSave();
    }
  }

  /**
   * RTL Medina Mushaf spread:
   * Odd page (1, 3, 5...) on RIGHT; even page (2, 4, 6...) on LEFT.
   */
  getSpreadFor(isSpread: boolean): { right: number; left: number | null } {
    if (!isSpread) return { right: this.page, left: null };
    const right = this.page % 2 === 1 ? this.page : this.page - 1;
    const left = right + 1 <= 604 ? right + 1 : null;
    return { right, left };
  }

  nextPage(isSpread: boolean): void {
    const step = isSpread ? 2 : 1;
    this.goToPage(this.page + step);
    this.selectedAyahKey = null;
  }

  prevPage(isSpread: boolean): void {
    const step = isSpread ? 2 : 1;
    this.goToPage(this.page - step);
    this.selectedAyahKey = null;
  }

  /** Always steps by 1 page (used for two-finger touchpad swipe). */
  stepSinglePage(delta: -1 | 1): void {
    const next = Math.max(1, Math.min(604, this.page + delta));
    if (next !== this.page) {
      this.page = next;
      this.selectedAyahKey = null;
      this.scheduleSave();
    }
  }

  setTheme(next: ThemeMode): void {
    this.theme = next;
    this.applyTheme();
    this.scheduleSave();
  }

  toggleTheme(): void {
    this.setTheme(this.theme === 'light' ? 'dark' : 'light');
  }

  setZoom(next: number): void {
    if (isPhoneDevice()) {
      this.zoom = 1;
      return;
    }
    this.zoom = Math.max(1, Math.min(2.4, Math.round(next * 100) / 100));
    this.scheduleSave();
  }

  zoomIn(): void {
    this.setZoom(this.zoom + 0.1);
  }

  zoomOut(): void {
    this.setZoom(this.zoom - 0.1);
  }

  resetZoom(): void {
    this.setZoom(1);
  }

  setModalFontScale(next: number): void {
    this.modalFontScale = Math.max(0.8, Math.min(1.5, Math.round(next * 100) / 100));
    this.scheduleSave();
  }

  toggleTranslation(): void {
    this.showTranslation = !this.showTranslation;
    this.scheduleSave();
  }

  toggleTafsir(): void {
    this.showTafsir = !this.showTafsir;
    this.scheduleSave();
  }

  setReciter(next: ReciterId): void {
    if (this.reciter === next) return;
    this.reciter = next;
    this.scheduleSave();
  }

  toggleSidebar(): void {
    const next = !this.sidebarOpen;
    if (next) {
      this.settingsOpen = false;
      this.paletteOpen = false;
    }
    this.sidebarOpen = next;
  }

  isFavorite(verseKey: string): boolean {
    return this.favorites.includes(verseKey);
  }

  toggleFavorite(verseKey: string): void {
    if (this.favorites.includes(verseKey)) {
      this.favorites = this.favorites.filter((k) => k !== verseKey);
    } else {
      this.favorites = [verseKey, ...this.favorites];
    }
    this.scheduleSave();
  }

  openAyah(ayah: ActiveAyah): void {
    if (this.settingsOpen || this.paletteOpen || this.sidebarOpen) return;
    this.selectedAyahKey = `${ayah.s}:${ayah.a}`;
    this.activeAyah = ayah;
  }

  closeAyah(): void {
    this.activeAyah = null;
    this.selectedAyahKey = null;
  }

  showToast(message: string): void {
    this.toast = message;
    if (this.toastTimer) clearTimeout(this.toastTimer);
    this.toastTimer = setTimeout(() => {
      this.toast = null;
    }, 1600);
  }
}

export const reader = new ReaderStore();
