import { SignInError } from './errors';
import type { AuthConfig, AuthProvider } from './providers';
import type { AuthClient, SignInOutcome } from './types';

/** Web shows both buttons; the providers are set up in the Supabase dashboard. */
export function isAppleSignInAvailable(): Promise<boolean> {
  return Promise.resolve(true);
}

/** Where Supabase sends the browser back to, with a one-time `code`. */
const AUTH_CALLBACK_PATH = '/auth/callback';

/**
 * Leaves the page for the provider's sign-in (a full-page redirect, not a
 * popup: the app sends `Cross-Origin-Opener-Policy: same-origin`, which breaks
 * popups). Supabase stores a PKCE verifier first, and the callback screen
 * exchanges the returned code for a session.
 */
export async function signInWith(
  provider: AuthProvider,
  auth: AuthClient,
  _config: AuthConfig,
  origin: string = globalThis.location.origin,
): Promise<SignInOutcome> {
  const { error } = await auth.signInWithOAuth({
    provider,
    options: { redirectTo: `${origin}${AUTH_CALLBACK_PATH}` },
  });
  if (error) throw new SignInError(provider);
  return 'redirecting';
}
