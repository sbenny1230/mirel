/**
 * Learn more about light and dark modes:
 * https://docs.expo.dev/guides/color-schemes/
 */

import { DarkTheme, DefaultTheme, type Theme } from 'expo-router';
import { useMemo } from 'react';

import { Colors } from '@/constants/theme';
import { useColorScheme } from '@/hooks/use-color-scheme';

function useScheme() {
  return useColorScheme() === 'dark' ? 'dark' : 'light';
}

/** The current palette's colours for the current colour scheme. */
export function useTheme() {
  return Colors[useScheme()];
}

/** The navigation theme (headers, screen backgrounds) in the current palette. */
export function useNavigationTheme(): Theme {
  const scheme = useScheme();
  return useMemo(() => {
    const base = scheme === 'dark' ? DarkTheme : DefaultTheme;
    const c = Colors[scheme];
    return {
      ...base,
      colors: {
        ...base.colors,
        primary: c.accentText,
        background: c.background,
        card: c.surface,
        text: c.text,
        border: c.border,
        notification: c.error,
      },
    };
  }, [scheme]);
}
