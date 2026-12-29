import { screen, userEvent } from '@testing-library/react-native';
import { Slot } from 'expo-router';
import { renderRouter } from 'expo-router/testing-library';
import { Text } from 'react-native';

import AuthCallbackScreen from '@/app/auth/callback';
import { SessionProvider } from '@/components/session-provider';

import { createFakeAuth, fakeSession, type FakeAuth } from '../../../../test/fake-auth';

jest.mock('@/lib/supabase', () => ({ supabase: { auth: {} } }));

async function renderCallback(fake: FakeAuth, url: string) {
  await renderRouter(
    {
      _layout: () => (
        <SessionProvider auth={fake.auth}>
          <Slot />
        </SessionProvider>
      ),
      index: () => <Text>Home</Text>,
      'sign-in': () => <Text>Sign-in screen</Text>,
      'auth/callback': AuthCallbackScreen,
    },
    { initialUrl: url },
  );
}

describe('AuthCallbackScreen', () => {
  it('exchanges the code once, then goes home when the session arrives', async () => {
    const fake = createFakeAuth();
    await renderCallback(fake, '/auth/callback?code=one-time-code');

    expect(await screen.findByRole('header', { name: 'Signing you in' })).toBeOnTheScreen();
    expect(screen.getByLabelText('Signing in')).toBeOnTheScreen();
    expect(fake.auth.exchangeCodeForSession).toHaveBeenCalledTimes(1);
    expect(fake.auth.exchangeCodeForSession).toHaveBeenCalledWith('one-time-code');

    await fake.emit('SIGNED_IN', fakeSession());

    expect(await screen.findByText('Home')).toBeOnTheScreen();
  });

  it('explains when the code is rejected, and offers a way back', async () => {
    const user = userEvent.setup();
    const fake = createFakeAuth();
    fake.auth.exchangeCodeForSession.mockResolvedValue({
      data: { user: null, session: null },
      error: new Error('invalid'),
    } as never);
    await renderCallback(fake, '/auth/callback?code=used-code');

    expect(await screen.findByRole('header', { name: "Sign-in didn't finish" })).toBeOnTheScreen();
    await user.press(screen.getByRole('button', { name: 'Back to sign in' }));

    expect(await screen.findByText('Sign-in screen')).toBeOnTheScreen();
  });

  it('explains when the exchange cannot reach Supabase', async () => {
    const fake = createFakeAuth();
    fake.auth.exchangeCodeForSession.mockRejectedValue(new Error('offline'));
    await renderCallback(fake, '/auth/callback?code=some-code');

    expect(await screen.findByRole('header', { name: "Sign-in didn't finish" })).toBeOnTheScreen();
  });

  it('does not try without a code', async () => {
    const fake = createFakeAuth();
    await renderCallback(fake, '/auth/callback');

    expect(await screen.findByRole('header', { name: "Sign-in didn't finish" })).toBeOnTheScreen();
    expect(fake.auth.exchangeCodeForSession).not.toHaveBeenCalled();
  });

  it('sends someone already signed in home', async () => {
    const fake = createFakeAuth({ initial: fakeSession() });
    await renderCallback(fake, '/auth/callback');

    expect(await screen.findByText('Home')).toBeOnTheScreen();
  });
});
