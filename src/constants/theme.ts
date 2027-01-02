/**
 * Mirel's design tokens: colour palettes (pastel, in light and dark), fonts,
 * spacing and radii. Screens use these through `useTheme()` and the themed
 * components, never raw hex values.
 */

import '@/global.css';

import { Platform } from 'react-native';

/**
 * A palette's colours for one colour scheme. Every pair the app draws together
 * meets WCAG 2.2 AA; `src/constants/__tests__/theme.test.ts` checks each one.
 */
export interface ThemeColors {
  /** Screen background: a very light (or, in dark mode, deep) pastel tint. */
  background: string;
  /** Cards, rows and input fields. */
  surface: string;
  /** A pressed or selected surface. */
  surfaceSelected: string;
  /** Borders that show where a control is. 3:1 on background and surface. */
  border: string;
  text: string;
  textSecondary: string;
  /** Fill for primary actions (buttons, the add button). */
  accent: string;
  /** Text and icons on `accent`. */
  onAccent: string;
  /** Soft highlight behind chips and badges. Text colours stay readable on it. */
  accentSoft: string;
  /** Accent-coloured text and icons (links) on background and surface. */
  accentText: string;
  /** Error text. */
  error: string;
  /** Older name for `surface`; prefer `surface` in new code. */
  backgroundElement: string;
  /** Older name for `surfaceSelected`; prefer `surfaceSelected` in new code. */
  backgroundSelected: string;
}

/** A named colour palette, in light and dark. */
export interface Palette {
  name: string;
  light: ThemeColors;
  dark: ThemeColors;
}

function colors(base: Omit<ThemeColors, 'backgroundElement' | 'backgroundSelected'>): ThemeColors {
  return { ...base, backgroundElement: base.surface, backgroundSelected: base.surfaceSelected };
}

/** Soft lavender: the default palette. */
const lavender: Palette = {
  name: 'Lavender',
  light: colors({
    background: '#F8F5FD',
    surface: '#EFE9FA',
    surfaceSelected: '#E2D8F5',
    border: '#857A9E',
    text: '#2A2340',
    textSecondary: '#585070',
    accent: '#CDBDF2',
    onAccent: '#2A2340',
    accentSoft: '#E6DDF9',
    accentText: '#5B3FA8',
    error: '#B3261E',
  }),
  // Deep, muted plum rather than pure black, so dark mode stays pastel.
  dark: colors({
    background: '#1B1726',
    surface: '#262033',
    surfaceSelected: '#342C47',
    border: '#8F86A8',
    text: '#F3EFFA',
    textSecondary: '#C3BBD6',
    accent: '#CDBDF2',
    onAccent: '#221C30',
    accentSoft: '#3B3254',
    accentText: '#CDBDF2',
    error: '#F2B8B5',
  }),
};

export const Palettes = { lavender } as const satisfies Record<string, Palette>;

/** The colours in use: the default palette until palettes can be chosen. */
export const Colors = { light: Palettes.lavender.light, dark: Palettes.lavender.dark };

export type ThemeColor = keyof ThemeColors;

export const Fonts = Platform.select({
  ios: {
    /** iOS `UIFontDescriptorSystemDesignDefault` */
    sans: 'system-ui',
    /** iOS `UIFontDescriptorSystemDesignSerif` */
    serif: 'ui-serif',
    /** iOS `UIFontDescriptorSystemDesignRounded` */
    rounded: 'ui-rounded',
    /** iOS `UIFontDescriptorSystemDesignMonospaced` */
    mono: 'ui-monospace',
  },
  default: {
    sans: 'normal',
    serif: 'serif',
    rounded: 'normal',
    mono: 'monospace',
  },
  web: {
    sans: 'var(--font-display)',
    serif: 'var(--font-serif)',
    rounded: 'var(--font-rounded)',
    mono: 'var(--font-mono)',
  },
});

export const Spacing = {
  half: 2,
  one: 4,
  two: 8,
  three: 16,
  four: 24,
  five: 32,
  six: 64,
} as const;

/** Corner radii. Soft, rounded shapes are part of the pastel look. */
export const Radius = {
  control: 14,
  card: 18,
  pill: 999,
} as const;

/** A centred column that stays readable on wide screens (tablets, web). */
export const Column = { width: '100%', maxWidth: 480, alignSelf: 'center' } as const;
