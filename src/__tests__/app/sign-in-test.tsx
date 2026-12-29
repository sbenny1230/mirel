import { screen, userEvent, waitFor } from '@testing-library/react-native';
import type { ReactElement } from 'react';
import { AccessibilityInfo } from 'react-native';

import SignInScreen from '@/app/sign-in';
import { SessionProvider } from '@/components/session-provider';
import { SignInError, readAuthConfig, signInWith } from '@/lib/auth';
import { isAppleSignInAvailable } from '@/lib/auth/sign-in';

import { createFakeAuth } from '../../../test/fake-auth';
import { renderWithProviders } from '../../../test/render-with-providers';

jest.mock('@/lib/supabase', () => ({ supabase: { auth: {} } }));
jest.mock('expo-apple-authentication', () =>
  jest.requireActual<object>('../../../test/expo-apple-authentication-mock'),
);
jest.mock('@/lib/auth/sign-in', () => ({
  isAppleSignInAvailable: jest.fn(() => Promise.resolve(true)),
  signInWith: jest.fn(),
}));
jest.mock('@/lib/auth/providers', () => ({
  ...jest.requireActual<object>('@/lib/auth/providers'),
  readAuthConfig: jest.fn(() => ({ googleWebClientId: 'web-id', googleIosClientId: 'ios-id' })),
}));

const signIn = jest.mocked(signInWith);

async function renderScreen(ui: ReactElement = <SignInScreen />) {
  const fake = createFakeAuth();
  await renderWithProviders(<SessionProvider auth={fake.auth}>{ui}</SessionProvider>);
  // Wait for the Apple availability check to settle.
  await screen.findByRole('button', { name: 'Continue with Apple' });
  return fake;
}

describe('SignInScreen', () => {
  beforeEach(() => {
    signIn.mockReset();
    jest.mocked(readAuthConfig).mockReturnValue({ googleWebClientId: 'web-id', googleIosClientId: 'ios-id' });
    jest.mocked(isAppleSignInAvailable).mockResolvedValue(true);
    jest.spyOn(console, 'warn').mockImplementation(() => undefined);
  });
  afterEach(() => {
    jest.restoreAllMocks();
  });

  it('has a heading and explains that signing in does not expose notes', async () => {
    await renderScreen();

    expect(screen.getByRole('header', { name: 'Sign in to Mirel' })).toBeOnTheScreen();
    expect(screen.getByText(/end-to-end encrypted/)).toBeOnTheScreen();
  });

  it('shows Apple and Google on iOS', async () => {
    await renderScreen();

    expect(screen.getByRole('button', { name: 'Continue with Apple' })).toBeOnTheScreen();
    expect(screen.getByRole('button', { name: 'Continue with Google' })).toBeOnTheScreen();
  });

  it('signs in with the chosen provider and the session client', async () => {
    const user = userEvent.setup();
    signIn.mockResolvedValue('signed-in');
    const fake = await renderScreen();

    await user.press(screen.getByRole('button', { name: 'Continue with Google' }));

    expect(signIn).toHaveBeenCalledWith('google', fake.auth, {
      googleWebClientId: 'web-id',
      googleIosClientId: 'ios-id',
    });
  });

  it('shows "Signing in" and blocks the other buttons until sign-in finishes', async () => {
    const user = userEvent.setup();
    let finish: ((outcome: 'cancelled') => void) | undefined;
    signIn.mockReturnValue(
      new Promise((resolve) => {
        finish = resolve;
      }),
    );
    await renderScreen();

    await user.press(screen.getByRole('button', { name: 'Continue with Google' }));

    expect(screen.getByLabelText('Signing in')).toBeOnTheScreen();
    const google = screen.getByRole('button', { name: 'Continue with Google' });
    expect(google).toBeDisabled();
    expect(google).toBeBusy();
    await user.press(screen.getByRole('button', { name: 'Continue with Apple' }));
    expect(signIn).toHaveBeenCalledTimes(1);

    finish?.('cancelled');
    await waitFor(() => {
      expect(screen.queryByLabelText('Signing in')).not.toBeOnTheScreen();
    });
  });

  it('says nothing when the user cancels', async () => {
    const user = userEvent.setup();
    signIn.mockResolvedValue('cancelled');
    await renderScreen();

    await user.press(screen.getByRole('button', { name: 'Continue with Apple' }));

    expect(screen.queryByRole('alert')).not.toBeOnTheScreen();
    expect(screen.getByRole('button', { name: 'Continue with Google' })).toBeEnabled();
  });

  it('shows and announces a friendly error when sign-in fails', async () => {
    const user = userEvent.setup();
    const announce = jest.spyOn(AccessibilityInfo, 'announceForAccessibility');
    signIn.mockRejectedValue(new SignInError('apple'));
    await renderScreen();

    await user.press(screen.getByRole('button', { name: 'Continue with Apple' }));

    const message = "Sign-in didn't work. Check your connection and try again.";
    expect(await screen.findByRole('alert')).toHaveTextContent(message);
    expect(announce).toHaveBeenCalledWith(message);
  });

  it('clears the error on the next attempt', async () => {
    const user = userEvent.setup();
    signIn.mockRejectedValueOnce(new SignInError('apple')).mockResolvedValueOnce('cancelled');
    await renderScreen();

    await user.press(screen.getByRole('button', { name: 'Continue with Apple' }));
    expect(await screen.findByRole('alert')).toBeOnTheScreen();
    await user.press(screen.getByRole('button', { name: 'Continue with Apple' }));

    expect(screen.queryByRole('alert')).not.toBeOnTheScreen();
  });

  it('keeps the spinner up while the browser leaves for the provider (web)', async () => {
    const user = userEvent.setup();
    signIn.mockResolvedValue('redirecting');
    await renderScreen();

    await user.press(screen.getByRole('button', { name: 'Continue with Google' }));

    expect(screen.getByLabelText('Signing in')).toBeOnTheScreen();
  });

  it('says so, and warns developers, when no sign-in method is configured', async () => {
    jest.mocked(readAuthConfig).mockReturnValue({});
    jest.mocked(isAppleSignInAvailable).mockResolvedValue(false);
    const fake = createFakeAuth();
    await renderWithProviders(
      <SessionProvider auth={fake.auth}>
        <SignInScreen />
      </SessionProvider>,
    );

    expect(await screen.findByText("Sign-in isn't set up in this build yet.")).toBeOnTheScreen();
    expect(screen.queryByRole('button')).not.toBeOnTheScreen();
    expect(console.warn).toHaveBeenCalledWith(expect.stringContaining('EXPO_PUBLIC_GOOGLE_WEB_CLIENT_ID'));
  });

  it('treats a failed Apple availability check as unavailable', async () => {
    jest.mocked(isAppleSignInAvailable).mockRejectedValue(new Error('native module missing'));
    const fake = createFakeAuth();
    await renderWithProviders(
      <SessionProvider auth={fake.auth}>
        <SignInScreen />
      </SessionProvider>,
    );

    expect(await screen.findByRole('button', { name: 'Continue with Google' })).toBeOnTheScreen();
    expect(screen.queryByRole('button', { name: 'Continue with Apple' })).not.toBeOnTheScreen();
  });
});
