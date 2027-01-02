/** How the app picks light or dark: follow the device, or always one of them. */
export type ThemeMode = 'system' | 'light' | 'dark';

export const THEME_MODES: readonly ThemeMode[] = ['system', 'light', 'dark'];

/** The synchronous subset of `localStorage` the preference needs. */
export interface PreferenceStorage {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
}

const THEME_MODE_STORAGE_KEY = 'mirel/appearance/theme-mode';

function isThemeMode(value: string | null): value is ThemeMode {
  return THEME_MODES.includes(value as ThemeMode);
}

/**
 * The saved theme mode, or `system` if there's none or it's unreadable. This is
 * a device preference, not user content: it stays on the device and is never
 * synced, so it needs no encryption (see docs/security-model.md).
 */
export function loadThemeMode(storage: PreferenceStorage | undefined): ThemeMode {
  try {
    const saved = storage?.getItem(THEME_MODE_STORAGE_KEY) ?? null;
    return isThemeMode(saved) ? saved : 'system';
  } catch {
    return 'system';
  }
}

/** Saves the theme mode. A storage failure only means it isn't remembered. */
function saveThemeMode(storage: PreferenceStorage | undefined, mode: ThemeMode): void {
  try {
    storage?.setItem(THEME_MODE_STORAGE_KEY, mode);
  } catch {
    // Keep the choice for this session; it just won't survive a restart.
  }
}

/** The colour scheme to draw: the saved mode, or the device's when it's `system`. */
export function resolveScheme(mode: ThemeMode, system: string | null | undefined): 'light' | 'dark' {
  if (mode !== 'system') return mode;
  return system === 'dark' ? 'dark' : 'light';
}

/** The saved theme mode, kept in memory, with change notifications for `useSyncExternalStore`. */
export interface ThemeModeStore {
  get: () => ThemeMode;
  set: (mode: ThemeMode) => void;
  subscribe: (listener: () => void) => () => void;
}

export function createThemeModeStore(storage: PreferenceStorage | undefined): ThemeModeStore {
  let mode = loadThemeMode(storage);
  const listeners = new Set<() => void>();
  return {
    get: () => mode,
    set: (next) => {
      mode = next;
      saveThemeMode(storage, next);
      for (const listener of listeners) listener();
    },
    subscribe: (listener) => {
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
      };
    },
  };
}
