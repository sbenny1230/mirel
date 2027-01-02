import { renderHook } from '@testing-library/react-native';
import { useColorScheme } from 'react-native';

import { Colors } from '@/constants/theme';
import { useNavigationTheme, useTheme } from '@/hooks/use-theme';

jest.mock('react-native/Libraries/Utilities/useColorScheme', () => ({
  __esModule: true,
  default: jest.fn(() => 'light'),
}));

const mockScheme = jest.mocked(useColorScheme);

describe('useTheme', () => {
  it.each(['light', 'dark'] as const)('gives the %s palette colours', async (scheme) => {
    mockScheme.mockReturnValue(scheme);
    const { result } = await renderHook(() => useTheme());
    expect(result.current).toBe(Colors[scheme]);
  });

  it('falls back to light when the system has no preference', async () => {
    mockScheme.mockReturnValue(null);
    const { result } = await renderHook(() => useTheme());
    expect(result.current).toBe(Colors.light);
  });
});

describe('useNavigationTheme', () => {
  it.each(['light', 'dark'] as const)('paints headers and screens in the %s palette', async (scheme) => {
    mockScheme.mockReturnValue(scheme);
    const { result } = await renderHook(() => useNavigationTheme());
    expect(result.current.dark).toBe(scheme === 'dark');
    expect(result.current.colors).toMatchObject({
      background: Colors[scheme].background,
      card: Colors[scheme].surface,
      text: Colors[scheme].text,
      primary: Colors[scheme].accentText,
    });
  });
});
