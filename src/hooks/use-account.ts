import { useSession } from '@/hooks/use-session';
import type { SessionState } from '@/lib/auth';

/**
 * Whether Mirel needs someone to sign in before using it. Off for now (owner's
 * call): someone signed out uses it as a guest, with their data only on this
 * device. Set to true to send signed-out people to the sign-in screen again.
 */
export const SIGN_IN_REQUIRED = false;

/**
 * The guest's id on this device. Selects their local vault and database. The
 * nil UUID: the on-device database needs a UUID, and Supabase never issues
 * this one to a real account.
 */
export const GUEST_USER_ID = '00000000-0000-0000-0000-000000000000';

export type Account =
  | { status: 'loading' }
  /** Signed out while sign-in is required. */
  | { status: 'none' }
  /** `localOnly`: a guest; nothing is sent to the server. */
  | { status: 'ready'; userId: string; localOnly: boolean };

/** Whose vault and data to open, given the sign-in state. */
export function accountFor(session: SessionState, signInRequired = SIGN_IN_REQUIRED): Account {
  if (session.status === 'loading') return { status: 'loading' };
  if (session.status === 'signed-in') return { status: 'ready', userId: session.userId, localOnly: false };
  return signInRequired ? { status: 'none' } : { status: 'ready', userId: GUEST_USER_ID, localOnly: true };
}

/** The account whose vault and data the app uses. Use inside <SessionProvider>. */
export function useAccount(): Account {
  return accountFor(useSession().state);
}
