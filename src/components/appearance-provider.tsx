import 'expo-sqlite/localStorage/install';

import { useMemo, useState, useSyncExternalStore, type ReactNode } from 'react';

import { AppearanceContext } from '@/hooks/use-appearance';
import { createThemeModeStore, type PreferenceStorage, type ThemeMode } from '@/lib/appearance';

/** `localStorage`, when there is one (not during web static rendering). */
function deviceStorage(): PreferenceStorage | undefined {
  return typeof localStorage === 'undefined' ? undefined : localStorage;
}

// Web static rendering can't know the saved choice, so the server snapshot is
// `system`; the saved mode takes over once the page hydrates. Native has no
// server render, so it starts with the saved mode and never flashes.
const serverMode = (): ThemeMode => 'system';

/** Owns the light/dark choice: loads it, saves it, and gives it to `useTheme()`. */
export function AppearanceProvider({ children }: Readonly<{ children: ReactNode }>) {
  const [store] = useState(() => createThemeModeStore(deviceStorage()));
  const mode = useSyncExternalStore(store.subscribe, store.get, serverMode);
  const value = useMemo(() => ({ mode, setMode: store.set }), [mode, store]);
  return <AppearanceContext value={value}>{children}</AppearanceContext>;
}
