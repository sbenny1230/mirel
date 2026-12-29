import { readFileSync, readdirSync } from 'node:fs';
import path from 'node:path';

import { screen, userEvent } from '@testing-library/react-native';
import { SplashScreen } from 'expo-router';
import { renderRouter } from 'expo-router/testing-library';
import { Text } from 'react-native';

import RootLayout from '@/app/_layout';
import HomeScreen from '@/app/index';

import { createFakeAuth, fakeSession, type FakeAuth } from '../../../test/fake-auth';

jest.mock('expo-router', () => ({
  ...jest.requireActual<object>('expo-router'),
  SplashScreen: { preventAutoHideAsync: jest.fn(() => Promise.resolve()), hide: jest.fn() },
}));

// The root layout uses the app's Supabase client; point it at a fake per test.
const mockAuth: { current: FakeAuth['auth'] | null } = { current: null };
jest.mock('@/lib/supabase', () => ({
  supabase: {
    get auth() {
      return mockAuth.current;
    },
  },
}));

// The root layout needs a real router, so it renders through Expo Router's
// test renderer instead of renderWithProviders. ObserveRoot.wrap returns a
// component type the router's stubs don't accept, so render it from a plain
// function component.
const Layout = () => <RootLayout />;
const SignInStub = () => <Text accessibilityRole="header">Sign in</Text>;

function useFakeAuth(options?: Parameters<typeof createFakeAuth>[0]) {
  const fake = createFakeAuth(options);
  mockAuth.current = fake.auth;
  return fake;
}

describe('RootLayout', () => {
  // Expo Router shows any route the layout doesn't list, with no guard.
  it('lists every screen, so none can skip the sign-in guard by accident', () => {
    const appDir = path.join(__dirname, '../../app');
    const layout = readFileSync(path.join(appDir, '_layout.tsx'), 'utf8');
    const screens = readdirSync(appDir, { recursive: true, encoding: 'utf8' })
      .filter(
        (file) => file.endsWith('.tsx') && !path.basename(file).startsWith('_') && !path.basename(file).startsWith('+'),
      )
      .map((file) => file.replace(/\.tsx$/, ''));

    expect(screens).toContain('sign-in');
    expect(screens.filter((name) => !layout.includes(`<Stack.Screen name="${name}"`))).toEqual([]);
  });

  it('shows a loading indicator until the stored session is restored, then hides the splash screen', async () => {
    const hide = jest.mocked(SplashScreen.hide);
    hide.mockClear();
    const fake = useFakeAuth({ restores: false });
    await renderRouter({ _layout: Layout, index: HomeScreen, 'sign-in': SignInStub });

    expect(screen.getByLabelText('Loading')).toBeOnTheScreen();
    expect(hide).not.toHaveBeenCalled();

    await fake.emit('INITIAL_SESSION', null);

    expect(screen.getByRole('header', { name: 'Sign in' })).toBeOnTheScreen();
    expect(hide).toHaveBeenCalled();
  });

  it('sends signed-out people to sign in', async () => {
    useFakeAuth();
    await renderRouter({ _layout: Layout, index: HomeScreen, 'sign-in': SignInStub });

    expect(await screen.findByRole('header', { name: 'Sign in' })).toBeOnTheScreen();
    expect(screen).toHavePathname('/sign-in');
  });

  it('shows the home screen to signed-in people, and never the sign-in screen', async () => {
    useFakeAuth({ initial: fakeSession() });
    await renderRouter({ _layout: Layout, index: HomeScreen, 'sign-in': SignInStub }, { initialUrl: '/sign-in' });

    expect(await screen.findByRole('header', { name: 'Mirel' })).toBeOnTheScreen();
    expect(screen).toHavePathname('/');
  });

  it('moves between the two as people sign in and out', async () => {
    const fake = useFakeAuth();
    await renderRouter({ _layout: Layout, index: HomeScreen, 'sign-in': SignInStub });
    expect(await screen.findByRole('header', { name: 'Sign in' })).toBeOnTheScreen();

    await fake.emit('SIGNED_IN', fakeSession());
    expect(await screen.findByRole('header', { name: 'Mirel' })).toBeOnTheScreen();

    await fake.emit('SIGNED_OUT', null);
    expect(await screen.findByRole('header', { name: 'Sign in' })).toBeOnTheScreen();
  });

  describe('when a screen crashes', () => {
    let shouldThrow = true;
    function FlakyScreen() {
      if (shouldThrow) throw new Error('render failed');
      return null;
    }

    beforeEach(() => {
      shouldThrow = true;
      // React logs caught render errors; keep the test output readable.
      jest.spyOn(console, 'error').mockImplementation(() => undefined);
    });

    afterEach(() => {
      jest.restoreAllMocks();
    });

    it('shows the retry screen, and recovers on retry', async () => {
      const user = userEvent.setup();
      useFakeAuth({ initial: fakeSession() });
      await renderRouter({ _layout: Layout, index: FlakyScreen, 'sign-in': SignInStub });

      expect(await screen.findByRole('header', { name: 'Something went wrong' })).toBeOnTheScreen();

      shouldThrow = false;
      await user.press(screen.getByRole('button', { name: 'Try again' }));

      expect(screen.queryByRole('header', { name: 'Something went wrong' })).not.toBeOnTheScreen();
    });
  });
});
