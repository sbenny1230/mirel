import type { AuthProvider } from './providers';

/**
 * A sign-in that failed for a reason other than the user cancelling.
 *
 * The message is fixed and the provider's error isn't attached: provider and
 * Supabase errors can include the user's email, and error reports leave the
 * device unencrypted (see docs/security-model.md, Telemetry).
 */
export class SignInError extends Error {
  readonly provider: AuthProvider;

  constructor(provider: AuthProvider) {
    super(`Sign-in with ${provider} failed`);
    this.name = 'SignInError';
    this.provider = provider;
  }
}
