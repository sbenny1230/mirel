import { AuthRetryableFetchError } from '@supabase/supabase-js';

import { createFakeAuth, fakeSession, memoryStorage } from '../../../../test/fake-auth';
import { watchSession, type SessionState } from '../session';

const LAST_USER = 'mirel/last-user-id';

const fakeStorage = (lastUser?: string) => memoryStorage(lastUser ? [[LAST_USER, lastUser]] : []);

const flush = () => new Promise((resolve) => setTimeout(resolve, 0));
const offline = { data: { session: null }, error: new AuthRetryableFetchError('offline', 0) } as never;

function watch(fake: ReturnType<typeof createFakeAuth>, storage = fakeStorage()) {
  const states: SessionState[] = [];
  const stop = watchSession(fake.auth, storage, (state) => states.push(state));
  return { states, stop, storage };
}

describe('watchSession', () => {
  it('remembers the user id, and forgets it on sign-out', async () => {
    const fake = createFakeAuth({ initial: fakeSession('u1') });
    const { states, storage } = watch(fake);
    await flush();
    expect(states).toEqual([{ status: 'signed-in', userId: 'u1' }]);
    expect(storage.getItem(LAST_USER)).toBe('u1');

    await fake.emit('SIGNED_OUT', null);
    expect(states.at(-1)).toEqual({ status: 'signed-out' });
    expect(storage.getItem(LAST_USER)).toBeNull();
  });

  it('opens straight away for the last user, and keeps them signed in while offline', async () => {
    const fake = createFakeAuth();
    fake.auth.getSession.mockResolvedValue(offline);
    const { states } = watch(fake, fakeStorage('u1'));
    expect(states).toEqual([{ status: 'signed-in', userId: 'u1' }]);

    await flush();
    expect(states).toHaveLength(1);
  });

  it('signs the last user out when Supabase says the session is gone', async () => {
    const { states, storage } = watch(createFakeAuth(), fakeStorage('u1'));
    await flush();

    expect(states.at(-1)).toEqual({ status: 'signed-out' });
    expect(storage.getItem(LAST_USER)).toBeNull();
  });

  it('is signed out when offline with nobody remembered', async () => {
    const fake = createFakeAuth();
    fake.auth.getSession.mockResolvedValue(offline);
    const { states } = watch(fake);
    await flush();

    expect(states).toEqual([{ status: 'signed-out' }]);
  });

  it('uses a session that turns up on the second look', async () => {
    const fake = createFakeAuth();
    fake.auth.getSession.mockResolvedValue({ data: { session: fakeSession('u2') }, error: null });
    const { states } = watch(fake);
    await flush();

    expect(states).toEqual([{ status: 'signed-in', userId: 'u2' }]);
  });

  it('is signed out if the check itself fails', async () => {
    const fake = createFakeAuth();
    fake.auth.getSession.mockRejectedValue(new Error('storage'));
    const { states } = watch(fake);
    await flush();

    expect(states).toEqual([{ status: 'signed-out' }]);
  });

  it('ignores a slow check once a newer event or stop has settled it', async () => {
    for (const settle of ['event', 'stop'] as const) {
      const fake = createFakeAuth({ restores: false });
      let finish: ((value: never) => void) | undefined;
      fake.auth.getSession.mockReturnValue(new Promise((resolve) => (finish = resolve)) as never);
      const { states, stop } = watch(fake);
      await fake.emit('INITIAL_SESSION', null);
      if (settle === 'event') await fake.emit('SIGNED_IN', fakeSession('u3'));
      else stop();
      finish?.({ data: { session: null }, error: null } as never);
      await flush();

      expect(states).toEqual(settle === 'event' ? [{ status: 'signed-in', userId: 'u3' }] : []);
    }
  });
});
