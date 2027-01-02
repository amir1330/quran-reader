/**
 * DankMaterialShell (DMS / Matugen) live dynamic theme mapper.
 * Maps ~/.cache/dms/dms-colors.json Material You tokens onto our CSS variables.
 */

export interface DmsPalette {
  background?: string;
  surface?: string;
  surface_container?: string;
  surface_container_lowest?: string;
  surface_container_low?: string;
  surface_container_high?: string;
  surface_container_highest?: string;
  on_surface?: string;
  on_surface_variant?: string;
  outline_variant?: string;
  primary?: string;
  on_primary?: string;
  secondary?: string;
  secondary_container?: string;
  inverse_surface?: string;
  inverse_on_surface?: string;
}

export interface DmsThemeFile {
  mode?: 'light' | 'dark';
  colors?: {
    light?: DmsPalette;
    dark?: DmsPalette;
  };
}

const DMS_VARS = [
  '--canvas',
  '--surface',
  '--surface-elevated',
  '--edge',
  '--edge-subtle',
  '--text',
  '--text-2',
  '--accent',
  '--accent-bg',
  '--accent-fg',
  '--hover',
  '--mushaf-paper',
  '--mushaf-ink',
  '--mushaf-green',
  '--mushaf-gold',
  '--tooltip-bg',
  '--tooltip-fg',
] as const;

export function parseDmsTheme(raw: string): DmsThemeFile | null {
  try {
    const parsed = JSON.parse(raw) as DmsThemeFile;
    if (parsed && parsed.colors && (parsed.colors.light || parsed.colors.dark)) {
      return parsed;
    }
    return null;
  } catch {
    return null;
  }
}

export function clearDmsCssVars(): void {
  if (typeof document === 'undefined') return;
  const style = document.documentElement.style;
  for (const name of DMS_VARS) {
    style.removeProperty(name);
  }
}

export function applyDmsCssVars(dms: DmsThemeFile, resolvedMode: 'light' | 'dark'): void {
  if (typeof document === 'undefined') return;
  const c = dms.colors?.[resolvedMode];
  if (!c) {
    clearDmsCssVars();
    return;
  }

  const s = document.documentElement.style;
  const set = (name: string, val?: string) => {
    if (val) s.setProperty(name, val);
  };

  set('--canvas', c.surface_container_low ?? c.background);
  set('--surface', resolvedMode === 'dark' ? (c.surface_container_high ?? c.surface_container ?? c.surface) : (c.surface_container ?? c.surface));
  set(
    '--surface-elevated',
    resolvedMode === 'dark'
      ? (c.surface_container_highest ?? c.surface_container_high ?? c.surface_container)
      : (c.surface_container_lowest ?? c.background ?? c.surface)
  );
  set('--edge', c.outline_variant);
  if (c.outline_variant) {
    s.setProperty('--edge-subtle', `color-mix(in srgb, ${c.outline_variant} 68%, transparent)`);
  }
  set('--text', c.on_surface);
  set('--text-2', c.on_surface_variant);
  set('--accent', c.primary);
  if (c.primary && (c.surface_container ?? c.surface)) {
    s.setProperty(
      '--accent-bg',
      `color-mix(in srgb, ${c.primary} 15%, ${c.surface_container ?? c.surface})`
    );
  }
  set('--accent-fg', c.on_primary);
  set('--hover', c.surface_container_highest ?? c.surface_container_high);

  // Mushaf paper matches the reading canvas cleanly while topbar/chrome (--surface) stays distinct
  set('--mushaf-paper', c.background ?? c.surface_container_low ?? c.surface);
  set('--mushaf-ink', c.on_surface);
  set('--mushaf-green', c.secondary_container ?? c.primary);
  set('--mushaf-gold', c.primary ?? c.secondary);

  set('--tooltip-bg', c.inverse_surface);
  set('--tooltip-fg', c.inverse_on_surface);
}
