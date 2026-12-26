import type { AuthChangeEvent, Session } from '@supabase/supabase-js';
import { act } from '@testing-library/react-native';

import type { AuthClient } from '@/lib/auth';

type Listener = (event: AuthChangeEvent, session: Session | null) => void;

export function fakeSession(userId = 'user-1'): Session {
  return {
    access_token: 'access',
    refresh_token: 'refresh',
    expires_in: 3600,
    token_type: 'bearer',
    user: { id: userId, app_metadata: {}, user_metadata: {}, aud: 'authenticated', created_at: '2026-12-26T00:00:00Z' },
  };
}

/** An in-memory `localStorage`, optionally with the last signed-in user remembered. */
export function memoryStorage(entries: readonly (readonly [string, string])[] = []) {
  const values = new Map(entries);
  return {
    getItem: (key: string) => values.get(key) ?? null,
    setItem: (key: string, value: string) => {
      values.set(key, value);
    },
    removeItem: (key: string) => {
      values.delete(key);
    },
  };
}

export interface FakeAuthOptions {
  /** The stored session Supabase "restores" at start. Default: none. */
  initial?: Session | null;
  /** False keeps the app loading: no `INITIAL_SESSION` until you `emit` one. */
  restores?: boolean;
}

/**
 * A stand-in for Supabase Auth. Like the real client, it reports the stored
 * session to each new listener as `INITIAL_SESSION`, after a tick.
 *
 * Also gives the app a fresh, empty `localStorage`, as on a new device
 * (the real one is installed by src/lib/supabase.ts, which UI tests mock).
 */
export function createFakeAuth({ initial = null, restores = true }: FakeAuthOptions = {}) {
  Object.defineProperty(globalThis, 'localStorage', { value: memoryStorage(), configurable: true });
  const listeners = new Set<Listener>();
  const unsubscribe = jest.fn();
  const auth = {
    onAuthStateChange: jest.fn((listener: Listener) => {
      listeners.add(listener);
      if (restores) {
        void Promise.resolve().then(() => {
          listener('INITIAL_SESSION', initial);
        });
      }
      return {
        data: {
          subscription: {
            id: 'fake',
            callback: listener,
            unsubscribe: () => {
              unsubscribe();
              listeners.delete(listener);
            },
          },
        },
      };
    }),
    getSession: jest.fn(() => Promise.resolve({ data: { session: initial }, error: null })),
    signInWithIdToken: jest.fn(() => Promise.resolve({ data: { user: null, session: null }, error: null })),
    signInWithOAuth: jest.fn(() =>
      Promise.resolve({ data: { provider: 'google', url: 'https://example.test' }, error: null }),
    ),
    exchangeCodeForSession: jest.fn(() => Promise.resolve({ data: { user: null, session: null }, error: null })),
  };
  return {
    auth: auth as unknown as AuthClient & typeof auth,
    unsubscribe,
    /** Sends an auth event to every listener, as Supabase would. */
    async emit(event: AuthChangeEvent, session: Session | null) {
      await act(() => {
        for (const listener of listeners) listener(event, session);
      });
    },
  };
}

export type FakeAuth = ReturnType<typeof createFakeAuth>;
