import { readFileSync, readdirSync } from 'node:fs';
import path from 'node:path';

import { screen, userEvent } from '@testing-library/react-native';
import { SplashScreen } from 'expo-router';
import { renderRouter } from 'expo-router/testing-library';
import { Text } from 'react-native';

import RootLayout from '@/app/_layout';
import AppLayout from '@/app/(app)/_layout';
import UnlockScreen from '@/app/unlock';

import { createFakeAuth, fakeSession, type FakeAuth } from '../../../test/fake-auth';
import { GUEST_USER_ID } from '@/hooks/use-account';
import { createLocalVaultBackend } from '@/lib/vault';

import { createFakeBackend, createTestVault, type FakeBackend } from '../../../test/fake-vault';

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

jest.mock('expo-sqlite/localStorage/install', () => ({}));
jest.mock('expo-crypto', () => ({ randomUUID: () => 'space-1' }));

// The vault runs for real against an in-memory server.
const mockBackend: { current: FakeBackend | null } = { current: null };
jest.mock('@/lib/vault/backend', () => ({ createSupabaseVaultBackend: () => mockBackend.current }));

const mockNoSpaces: string[] = [];
const mockDispose = jest.fn();
const mockOpened = jest.fn<undefined, [string]>();
jest.mock('@/lib/sync/app-session', () => {
  const opener = (kind: string) => (userId: string) => {
    mockOpened(`${kind}:${userId}`);
    return Promise.resolve({
      start: () => Promise.resolve(),
      dispose: mockDispose,
      getSpaceIds: () => mockNoSpaces,
      subscribeSpaces: () => () => undefined,
    });
  };
  return { openAppSyncSession: opener('server'), openLocalSyncSession: opener('device') };
});

// The root layout needs a real router, so it renders through Expo Router's
// test renderer instead of renderWithProviders. ObserveRoot.wrap returns a
// component type the router's stubs don't accept, so render it from a plain
// function component.
const Layout = () => <RootLayout />;
const SignInStub = () => <Text accessibilityRole="header">Sign in</Text>;

function setUpAuth(options?: Parameters<typeof createFakeAuth>[0]) {
  const fake = createFakeAuth(options);
  mockAuth.current = fake.auth;
  return fake;
}

const PHRASE = 'correct horse battery';

/** The app's routes, with stubs for screens tested elsewhere. */
const routes = {
  _layout: Layout,
  '(app)/_layout': AppLayout,
  // The people screens read through the sync session; they have their own tests.
  '(app)/index': () => <Text accessibilityRole="header">People</Text>,
  '(app)/person/new': () => <Text accessibilityRole="header">Add a person</Text>,
  '(app)/person/[id]/index': () => <Text accessibilityRole="header">Person</Text>,
  '(app)/person/[id]/edit': () => <Text accessibilityRole="header">Edit person</Text>,
  '(app)/space/new': () => <Text accessibilityRole="header">New shared space</Text>,
  'sign-in': SignInStub,
  'create-vault': () => <Text accessibilityRole="header">Create vault</Text>,
  unlock: UnlockScreen,
  recover: () => <Text accessibilityRole="header">Recover</Text>,
};

/** Signed in on a new device, with a vault made elsewhere. */
async function setUpExistingVault() {
  const backend = createFakeBackend();
  mockBackend.current = backend;
  const { controller } = createTestVault(backend);
  await controller.start();
  await controller.finishCreate(await controller.create(PHRASE));
  return backend;
}

async function unlock() {
  const user = userEvent.setup();
  await user.type(await screen.findByLabelText('Passphrase'), PHRASE);
  await user.press(screen.getByRole('button', { name: 'Unlock' }));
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
      // The layout guards the whole (app) folder at once.
      .map((file) => (file.startsWith('(app)/') ? '(app)' : file.replace(/\.tsx$/, '')));

    expect(screens).toContain('sign-in');
    expect(screens.filter((name) => !layout.includes(`<Stack.Screen name="${name}"`))).toEqual([]);
  });

  it('shows a loading indicator until the stored session is restored, then hides the splash screen', async () => {
    const hide = jest.mocked(SplashScreen.hide);
    hide.mockClear();
    const fake = setUpAuth({ restores: false });
    await renderRouter(routes);
    expect(screen.getByLabelText('Loading')).toBeOnTheScreen();
    expect(hide).not.toHaveBeenCalled();

    await fake.emit('SIGNED_OUT', null);
    // Sign-in is off for now: they continue as a guest, starting with a passphrase.
    expect(await screen.findByRole('header', { name: 'Create vault' })).toBeOnTheScreen();
    expect(hide).toHaveBeenCalled();
  });

  it('lets signed-out people in as a guest without contacting the server, whatever they open', async () => {
    const server = createFakeBackend();
    mockBackend.current = server;
    setUpAuth();
    await renderRouter(routes, { initialUrl: '/sign-in' });
    expect(await screen.findByRole('header', { name: 'Create vault' })).toBeOnTheScreen();
    expect(screen).toHavePathname('/create-vault');
    expect(server.fetchBundle).not.toHaveBeenCalled();
  });

  it("opens a guest's vault from this device, with data that stays on the device", async () => {
    // A fresh device: setUpAuth gives the app an empty localStorage.
    setUpAuth();
    const { controller } = createTestVault(createFakeBackend(), {
      userId: GUEST_USER_ID,
      backend: createLocalVaultBackend(localStorage, GUEST_USER_ID),
    });
    await controller.start();
    await controller.finishCreate(await controller.create(PHRASE));
    mockOpened.mockClear();

    await renderRouter(routes, { initialUrl: '/' });
    expect(await screen.findByRole('header', { name: 'Unlock Mirel' })).toBeOnTheScreen();
    await unlock();

    expect(await screen.findByRole('header', { name: 'People' })).toBeOnTheScreen();
    expect(mockOpened).toHaveBeenCalledWith(`device:${GUEST_USER_ID}`);
    expect(mockOpened).not.toHaveBeenCalledWith(expect.stringMatching(/^server:/));
  });

  it('sends signed-in people without a vault to create one', async () => {
    mockBackend.current = createFakeBackend();
    setUpAuth({ initial: fakeSession() });
    await renderRouter(routes);
    expect(await screen.findByRole('header', { name: 'Create vault' })).toBeOnTheScreen();
  });

  it('asks for the passphrase, then opens the app; signing out closes it and stops sync', async () => {
    await setUpExistingVault();
    const fake = setUpAuth({ initial: fakeSession() });
    await renderRouter(routes, { initialUrl: '/' });
    expect(await screen.findByRole('header', { name: 'Unlock Mirel' })).toBeOnTheScreen();
    await unlock();
    expect(await screen.findByRole('header', { name: 'People' })).toBeOnTheScreen();
    expect(screen).toHavePathname('/');

    mockDispose.mockClear();
    await fake.emit('SIGNED_OUT', null);
    // Their vault and data close; the app continues as a guest.
    expect(await screen.findByRole('header', { name: 'Create vault' })).toBeOnTheScreen();
    expect(mockDispose).toHaveBeenCalledTimes(1);
  });

  it('explains when a new device is offline, and tries again', async () => {
    const backend = await setUpExistingVault();
    backend.fetchBundle.mockRejectedValueOnce(new Error('offline'));
    setUpAuth({ initial: fakeSession() });
    await renderRouter(routes);
    expect(await screen.findByRole('header', { name: "Can't reach Mirel" })).toBeOnTheScreen();
    await userEvent.setup().press(screen.getByRole('button', { name: 'Try again' }));
    expect(await screen.findByRole('header', { name: 'Unlock Mirel' })).toBeOnTheScreen();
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
      setUpAuth();
      await renderRouter({ ...routes, 'create-vault': FlakyScreen });

      expect(await screen.findByRole('header', { name: 'Something went wrong' })).toBeOnTheScreen();

      shouldThrow = false;
      await user.press(screen.getByRole('button', { name: 'Try again' }));

      expect(screen.queryByRole('header', { name: 'Something went wrong' })).not.toBeOnTheScreen();
    });
  });
});
