import { createThemeModeStore, loadThemeMode, resolveScheme, type PreferenceStorage } from '@/lib/appearance';

function memoryStorage(initial: Record<string, string> = {}): PreferenceStorage & { data: Record<string, string> } {
  const data = { ...initial };
  return {
    data,
    getItem: (key) => data[key] ?? null,
    setItem: (key, value) => {
      data[key] = value;
    },
  };
}

const STORAGE_KEY = 'mirel/appearance/theme-mode';

const broken: PreferenceStorage = {
  getItem: () => {
    throw new Error('disk error');
  },
  setItem: () => {
    throw new Error('disk full');
  },
};

describe('loadThemeMode', () => {
  it.each(['system', 'light', 'dark'] as const)('reads a saved %s', (mode) => {
    expect(loadThemeMode(memoryStorage({ [STORAGE_KEY]: mode }))).toBe(mode);
  });

  it('follows the device when nothing is saved, the value is unknown, or there is no storage', () => {
    expect(loadThemeMode(memoryStorage())).toBe('system');
    expect(loadThemeMode(memoryStorage({ [STORAGE_KEY]: 'sepia' }))).toBe('system');
    expect(loadThemeMode(undefined)).toBe('system');
  });

  it('follows the device when storage fails', () => {
    expect(loadThemeMode(broken)).toBe('system');
  });
});

describe('createThemeModeStore', () => {
  it('starts with the saved mode, saves changes and tells subscribers', () => {
    const storage = memoryStorage({ [STORAGE_KEY]: 'light' });
    const store = createThemeModeStore(storage);
    const listener = jest.fn();
    const unsubscribe = store.subscribe(listener);

    expect(store.get()).toBe('light');
    store.set('dark');

    expect(store.get()).toBe('dark');
    expect(storage.data[STORAGE_KEY]).toBe('dark');
    expect(listener).toHaveBeenCalledTimes(1);

    unsubscribe();
    store.set('system');
    expect(listener).toHaveBeenCalledTimes(1);
  });

  it('keeps a choice for the session when it cannot be saved', () => {
    const store = createThemeModeStore(broken);
    store.set('dark');
    expect(store.get()).toBe('dark');
  });

  it('works with no storage at all (web static rendering)', () => {
    const store = createThemeModeStore(undefined);
    store.set('light');
    expect(store.get()).toBe('light');
  });
});

describe('resolveScheme', () => {
  it('uses the chosen mode over the device', () => {
    expect(resolveScheme('dark', 'light')).toBe('dark');
    expect(resolveScheme('light', 'dark')).toBe('light');
  });

  it('follows the device for system, and treats no preference as light', () => {
    expect(resolveScheme('system', 'dark')).toBe('dark');
    expect(resolveScheme('system', 'light')).toBe('light');
    expect(resolveScheme('system', null)).toBe('light');
    expect(resolveScheme('system', undefined)).toBe('light');
  });
});
