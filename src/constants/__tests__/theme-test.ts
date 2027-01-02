import { Palettes, type ThemeColors } from '@/constants/theme';

/** WCAG 2.x relative luminance of a `#rrggbb` colour. */
function luminance(hex: string): number {
  const [r = 0, g = 0, b = 0] = [1, 3, 5].map((i) => {
    const v = Number.parseInt(hex.slice(i, i + 2), 16) / 255;
    return v <= 0.039_28 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

function contrast(a: string, b: string): number {
  const [light, dark] = [luminance(a), luminance(b)].sort((x, y) => y - x) as [number, number];
  return (light + 0.05) / (dark + 0.05);
}

type Key = keyof ThemeColors;

/** Every foreground the app draws on each background, with the ratio it needs. */
const PAIRS: readonly [foreground: Key, backgrounds: readonly Key[], minimum: number][] = [
  // Body text: 4.5:1 (WCAG 1.4.3).
  ['text', ['background', 'surface', 'surfaceSelected', 'accentSoft'], 4.5],
  ['textSecondary', ['background', 'surface', 'surfaceSelected', 'accentSoft'], 4.5],
  ['accentText', ['background', 'surface', 'surfaceSelected', 'accentSoft'], 4.5],
  ['error', ['background', 'surface', 'surfaceSelected', 'accentSoft'], 4.5],
  ['onAccent', ['accent'], 4.5],
  // Control boundaries: 3:1 (WCAG 1.4.11).
  ['border', ['background', 'surface'], 3],
];

const cases = Object.entries(Palettes).flatMap(([id, palette]) =>
  (['light', 'dark'] as const).flatMap((scheme) =>
    PAIRS.flatMap(([foreground, backgrounds, minimum]) =>
      backgrounds.map((background) => ({ id, scheme, colors: palette[scheme], foreground, background, minimum })),
    ),
  ),
);

describe('palettes', () => {
  it.each(cases)(
    '$id $scheme: $foreground on $background meets $minimum:1',
    ({ colors, foreground, background, minimum }) => {
      expect(contrast(colors[foreground], colors[background])).toBeGreaterThanOrEqual(minimum);
    },
  );

  it('uses only #rrggbb colours, so contrast can be checked', () => {
    for (const palette of Object.values(Palettes)) {
      for (const colors of [palette.light, palette.dark]) {
        for (const key of Object.keys(colors) as Key[]) {
          expect(colors[key]).toMatch(/^#[0-9A-F]{6}$/i);
        }
      }
    }
  });

  it('keeps the legacy surface names in step with the new ones', () => {
    for (const palette of Object.values(Palettes)) {
      for (const colors of [palette.light, palette.dark]) {
        expect(colors.backgroundElement).toBe(colors.surface);
        expect(colors.backgroundSelected).toBe(colors.surfaceSelected);
      }
    }
  });
});
