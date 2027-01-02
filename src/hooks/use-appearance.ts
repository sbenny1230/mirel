import { createContext, useContext } from 'react';

import type { ThemeMode } from '@/lib/appearance';

interface AppearanceContextValue {
  mode: ThemeMode;
  setMode: (mode: ThemeMode) => void;
}

/** Outside an AppearanceProvider the app follows the device. */
export const AppearanceContext = createContext<AppearanceContextValue>({
  mode: 'system',
  setMode: () => {
    // No provider: nothing to save to.
  },
});

/** The theme mode the person chose, and a way to change it. */
export function useAppearance() {
  return useContext(AppearanceContext);
}
