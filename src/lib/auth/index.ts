export { SignInError } from './errors';
export { createNonce, type Nonce } from './nonce';
export {
  availableProviders,
  missingConfigWarnings,
  readAuthConfig,
  type AuthConfig,
  type AuthPlatform,
  type AuthProvider,
} from './providers';
export { isAppleSignInAvailable, signInWith } from './sign-in';
export { watchSession, type SessionState, type SessionStorage } from './session';
export type { AuthClient, SignInOutcome } from './types';
