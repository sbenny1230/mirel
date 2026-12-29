import { isAuthRetryableFetchError, type Session } from '@supabase/supabase-js';

import type { AuthClient } from './types';

export type SessionState = { status: 'loading' } | { status: 'signed-out' } | { status: 'signed-in'; userId: string };

export type SessionStorage = Pick<Storage, 'getItem' | 'setItem' | 'removeItem'>;

/** The last signed-in user's id. Routing metadata, not a credential. */
const LAST_USER = 'mirel/last-user-id';

/**
 * Reports who is signed in, now and on every change. Returns a stop function.
 *
 * Access tokens last about an hour, and Supabase reports an expired one it
 * can't refresh as "no session", even when the only problem is the network.
 * Mirel must open offline, so the last user stays signed in until Supabase
 * positively says otherwise. This grants no access to data: the server still
 * checks every request, and on-device content stays locked in the vault.
 */
export function watchSession(
  auth: AuthClient,
  storage: SessionStorage,
  onChange: (state: SessionState) => void,
): () => void {
  let stopped = false;
  let latest = 0;

  const signedIn = (session: Session) => {
    storage.setItem(LAST_USER, session.user.id);
    onChange({ status: 'signed-in', userId: session.user.id });
  };
  const signedOut = () => {
    storage.removeItem(LAST_USER);
    onChange({ status: 'signed-out' });
  };

  const lastUser = storage.getItem(LAST_USER);
  if (lastUser) onChange({ status: 'signed-in', userId: lastUser });

  /** "No session" at launch: signed out for real, or just offline? */
  async function checkMissingSession(event: number) {
    const { data, error } = await auth.getSession();
    // A newer event has already settled it.
    if (stopped || event !== latest) return;
    if (data.session) signedIn(data.session);
    else if (!lastUser || !isAuthRetryableFetchError(error)) signedOut();
  }

  const {
    data: { subscription },
  } = auth.onAuthStateChange((event, session) => {
    latest += 1;
    if (session) signedIn(session);
    // Not awaited: Supabase holds its lock until this callback returns.
    else if (event === 'INITIAL_SESSION') checkMissingSession(latest).catch(signedOut);
    else signedOut();
  });

  return () => {
    stopped = true;
    subscription.unsubscribe();
  };
}
