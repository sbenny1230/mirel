import * as AppleAuthentication from 'expo-apple-authentication';
import { Platform } from 'react-native';
import {
  GoogleOneTapSignIn,
  isCancelledResponse,
  isErrorWithCode,
  isNoSavedCredentialFoundResponse,
  isSuccessResponse,
  statusCodes,
  type OneTapResponse,
} from 'react-native-nitro-google-signin';

import { SignInError } from './errors';
import { createNonce } from './nonce';
import type { AuthConfig, AuthProvider } from './providers';
import type { AuthClient, SignInOutcome } from './types';

/** Native sign-in. The web version, sign-in.web.ts, redirects instead. */
export async function isAppleSignInAvailable(): Promise<boolean> {
  return Platform.OS === 'ios' && AppleAuthentication.isAvailableAsync();
}

function isAppleCancel(error: unknown): boolean {
  return typeof error === 'object' && error !== null && (error as { code?: unknown }).code === 'ERR_REQUEST_CANCELED';
}

async function signInWithApple(auth: AuthClient): Promise<SignInOutcome> {
  const nonce = await createNonce();
  let identityToken: string | null;
  try {
    const credential = await AppleAuthentication.signInAsync({
      // Email only; Mirel has no use for the name.
      requestedScopes: [AppleAuthentication.AppleAuthenticationScope.EMAIL],
      nonce: nonce.hashed,
    });
    identityToken = credential.identityToken;
  } catch (error) {
    if (isAppleCancel(error)) return 'cancelled';
    throw new SignInError('apple');
  }
  if (!identityToken) throw new SignInError('apple');
  const { error } = await auth.signInWithIdToken({ provider: 'apple', token: identityToken, nonce: nonce.raw });
  if (error) throw new SignInError('apple');
  return 'signed-in';
}

/**
 * Saved account first, then the account picker, then Google's own sign-in
 * sheet. iOS skips the first step: there the library returns a saved ID token
 * without this attempt's nonce, which Supabase rejects every time.
 */
async function pickGoogleAccount(): Promise<OneTapResponse> {
  await GoogleOneTapSignIn.checkPlayServices();
  let response = Platform.OS === 'ios' ? await GoogleOneTapSignIn.createAccount() : await GoogleOneTapSignIn.signIn();
  if (isNoSavedCredentialFoundResponse(response)) response = await GoogleOneTapSignIn.createAccount();
  if (isNoSavedCredentialFoundResponse(response)) response = await GoogleOneTapSignIn.presentExplicitSignIn();
  return response;
}

async function signInWithGoogle(auth: AuthClient, config: AuthConfig): Promise<SignInOutcome> {
  if (!config.googleWebClientId) throw new SignInError('google');
  const nonce = await createNonce();
  GoogleOneTapSignIn.configure({
    webClientId: config.googleWebClientId,
    iosClientId: config.googleIosClientId ?? null,
    nonce: nonce.hashed,
  });
  let response: OneTapResponse;
  try {
    response = await pickGoogleAccount();
  } catch (error) {
    if (isErrorWithCode(error) && error.code === statusCodes.SIGN_IN_CANCELLED) return 'cancelled';
    throw new SignInError('google');
  }
  if (isCancelledResponse(response)) return 'cancelled';
  if (!isSuccessResponse(response)) throw new SignInError('google');
  const { error } = await auth.signInWithIdToken({
    provider: 'google',
    token: response.data.idToken,
    nonce: nonce.raw,
  });
  // Supabase has the session now, so drop Google's saved token and profile. Best effort.
  await GoogleOneTapSignIn.signOut().catch(() => undefined);
  if (error) throw new SignInError('google');
  return 'signed-in';
}

/**
 * Signs in with the provider's native sheet, then hands its ID token to
 * Supabase. Resolves `cancelled` if the user backs out; throws `SignInError`
 * for anything else.
 */
export function signInWith(provider: AuthProvider, auth: AuthClient, config: AuthConfig): Promise<SignInOutcome> {
  return provider === 'apple' ? signInWithApple(auth) : signInWithGoogle(auth, config);
}
