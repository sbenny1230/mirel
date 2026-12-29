import { act, render, screen } from '@testing-library/react-native';
import { Text } from 'react-native';

import { SessionProvider } from '@/components/session-provider';
import { useSession } from '@/hooks/use-session';

import type * as FakeAuthModule from '../../../test/fake-auth';
import { createFakeAuth, fakeSession } from '../../../test/fake-auth';

jest.mock('@/lib/supabase', () => {
  const { createFakeAuth: create, fakeSession: session } =
    jest.requireActual<typeof FakeAuthModule>('../../../test/fake-auth');
  return { supabase: { auth: create({ initial: session('default-user') }).auth } };
});

function Status() {
  const { state } = useSession();
  return <Text>{state.status === 'signed-in' ? `signed in as ${state.userId}` : state.status}</Text>;
}

describe('SessionProvider', () => {
  it('stays loading until Supabase restores the stored session', async () => {
    const fake = createFakeAuth({ restores: false });
    await render(
      <SessionProvider auth={fake.auth}>
        <Status />
      </SessionProvider>,
    );

    expect(screen.getByText('loading')).toBeOnTheScreen();
  });

  it('reports a restored session as signed in', async () => {
    const fake = createFakeAuth({ initial: fakeSession('user-7') });
    await render(
      <SessionProvider auth={fake.auth}>
        <Status />
      </SessionProvider>,
    );

    expect(await screen.findByText('signed in as user-7')).toBeOnTheScreen();
  });

  it('follows sign-in and sign-out', async () => {
    const fake = createFakeAuth();
    await render(
      <SessionProvider auth={fake.auth}>
        <Status />
      </SessionProvider>,
    );
    expect(await screen.findByText('signed-out')).toBeOnTheScreen();

    await fake.emit('SIGNED_IN', fakeSession('user-1'));
    expect(screen.getByText('signed in as user-1')).toBeOnTheScreen();

    await fake.emit('SIGNED_OUT', null);
    expect(screen.getByText('signed-out')).toBeOnTheScreen();
  });

  it('stops listening when unmounted', async () => {
    const fake = createFakeAuth();
    const { unmount } = await render(
      <SessionProvider auth={fake.auth}>
        <Status />
      </SessionProvider>,
    );

    await act(() => unmount());

    expect(fake.unsubscribe).toHaveBeenCalledTimes(1);
  });

  it('defaults to the app Supabase client', async () => {
    await render(
      <SessionProvider>
        <Status />
      </SessionProvider>,
    );

    expect(await screen.findByText('signed in as default-user')).toBeOnTheScreen();
  });
});

describe('useSession', () => {
  it('explains when it is used outside the provider', async () => {
    jest.spyOn(console, 'error').mockImplementation(() => undefined);
    await expect(render(<Status />)).rejects.toThrow('useSession must be used inside <SessionProvider>');
    jest.restoreAllMocks();
  });
});
