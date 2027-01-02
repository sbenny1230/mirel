import { screen, userEvent } from '@testing-library/react-native';
import { router } from 'expo-router';
import { useColorScheme } from 'react-native';

import AppearanceScreen from '@/app/(app)/settings/appearance';
import { Colors } from '@/constants/theme';

import { renderWithProviders } from '../../../../../test/render-with-providers';

jest.mock('expo-sqlite/localStorage/install', () => ({}));
jest.mock('react-native/Libraries/Utilities/useColorScheme', () => ({
  __esModule: true,
  default: jest.fn(() => 'light'),
}));
jest.mock('expo-router', () => ({
  ...jest.requireActual<object>('expo-router'),
  router: { back: jest.fn(), canGoBack: jest.fn(() => true), replace: jest.fn() },
}));

const mockScheme = jest.mocked(useColorScheme);

/** A fresh, empty on-device store for each test, as on a new install. */
function freshLocalStorage() {
  const data = new Map<string, string>();
  Object.defineProperty(globalThis, 'localStorage', {
    configurable: true,
    value: {
      getItem: (key: string) => data.get(key) ?? null,
      setItem: (key: string, value: string) => data.set(key, value),
    },
  });
}

beforeEach(() => {
  jest.clearAllMocks();
  mockScheme.mockReturnValue('light');
  freshLocalStorage();
});

describe('AppearanceScreen', () => {
  it('offers System, Light and Dark as a labelled radio group, with System chosen at first', async () => {
    await renderWithProviders(<AppearanceScreen />);

    expect(screen.getByRole('header', { name: 'Appearance' })).toBeOnTheScreen();
    // Not an accessibility element itself (that would hide the options from VoiceOver), so find it by label.
    expect(screen.getByLabelText('Theme')).toHaveProp('accessibilityRole', 'radiogroup');
    expect(screen.getByRole('radio', { name: 'System' })).toBeChecked();
    expect(screen.getByRole('radio', { name: 'Light' })).not.toBeChecked();
    expect(screen.getByRole('radio', { name: 'Dark' })).not.toBeChecked();
  });

  it('switches to dark colours straight away when Dark is chosen', async () => {
    await renderWithProviders(<AppearanceScreen />);
    expect(screen.getByText('Appearance')).toHaveStyle({ color: Colors.light.text });

    await userEvent.setup().press(screen.getByRole('radio', { name: 'Dark' }));

    expect(screen.getByRole('radio', { name: 'Dark' })).toBeChecked();
    expect(screen.getByRole('radio', { name: 'System' })).not.toBeChecked();
    expect(screen.getByText('Appearance')).toHaveStyle({ color: Colors.dark.text });
  });

  it('remembers the choice after the app restarts', async () => {
    const { unmount } = await renderWithProviders(<AppearanceScreen />);
    await userEvent.setup().press(screen.getByRole('radio', { name: 'Dark' }));
    await unmount();

    await renderWithProviders(<AppearanceScreen />);

    expect(screen.getByRole('radio', { name: 'Dark' })).toBeChecked();
    expect(screen.getByText('Appearance')).toHaveStyle({ color: Colors.dark.text });
  });

  it('follows the device on System, and ignores it on Light', async () => {
    mockScheme.mockReturnValue('dark');
    await renderWithProviders(<AppearanceScreen />);
    expect(screen.getByText('Appearance')).toHaveStyle({ color: Colors.dark.text });

    await userEvent.setup().press(screen.getByRole('radio', { name: 'Light' }));

    expect(screen.getByText('Appearance')).toHaveStyle({ color: Colors.light.text });
  });

  it('goes back to the people list', async () => {
    await renderWithProviders(<AppearanceScreen />);
    await userEvent.setup().press(screen.getByRole('button', { name: 'Back to people' }));
    expect(router.back).toHaveBeenCalled();
  });
});
