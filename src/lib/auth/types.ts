import type { SupabaseClient } from '@supabase/supabase-js';

/** The parts of Supabase Auth the app uses. Tests pass a fake. */
export type AuthClient = Pick<
  SupabaseClient['auth'],
  'onAuthStateChange' | 'getSession' | 'signInWithIdToken' | 'signInWithOAuth' | 'exchangeCodeForSession'
>;

/**
 * - `signed-in`: Supabase has a session; the session provider sees it next.
 * - `cancelled`: the user closed the provider's sheet. Not an error.
 * - `redirecting` (web): the page is leaving for the provider.
 */
export type SignInOutcome = 'signed-in' | 'cancelled' | 'redirecting';
