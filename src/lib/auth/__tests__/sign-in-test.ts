import * as AppleAuthentication from 'expo-apple-authentication';
import { Platform } from 'react-native';
import { GoogleOneTapSignIn } from 'react-native-nitro-google-signin';

import { createFakeAuth } from '../../../../test/fake-auth';
import { SignInError } from '../errors';
import type { AuthConfig } from '../providers';
import { isAppleSignInAvailable, signInWith } from '../sign-in';

jest.mock('../nonce', () => ({
  createNonce: () => Promise.resolve({ raw: 'raw-nonce', hashed: 'hashed-nonce' }),
}));

jest.mock('expo-apple-authentication', () => ({
  AppleAuthenticationScope: { FULL_NAME: 0, EMAIL: 1 },
  isAvailableAsync: jest.fn(() => Promise.resolve(true)),
  signInAsync: jest.fn(),
}));

jest.mock('react-native-nitro-google-signin', () => {
  const type = (t: string) => (r: { type: string }) => r.type === t;
  return {
    GoogleOneTapSignIn: {
      configure: jest.fn(),
      checkPlayServices: jest.fn(() => Promise.resolve()),
      signIn: jest.fn(),
      createAccount: jest.fn(),
      presentExplicitSignIn: jest.fn(),
      signOut: jest.fn(() => Promise.resolve()),
    },
    isSuccessResponse: type('success'),
    isCancelledResponse: type('cancelled'),
    isNoSavedCredentialFoundResponse: type('noSavedCredentialFound'),
    isErrorWithCode: (e: unknown) => typeof e === 'object' && e !== null && 'code' in e,
    statusCodes: { SIGN_IN_CANCELLED: 'SIGN_IN_CANCELLED' },
  };
});

const google = jest.mocked(GoogleOneTapSignIn);
const appleSignIn = jest.mocked(AppleAuthentication.signInAsync);
const config = { googleWebClientId: 'web-id', googleIosClientId: 'ios-id' };
const success = { type: 'success', data: { idToken: 'google-id-token' } };
const noSaved = { type: 'noSavedCredentialFound', data: null };

describe('isAppleSignInAvailable', () => {
  it('asks the device on iOS', async () => {
    expect(await isAppleSignInAvailable()).toBe(true);
  });

  it('is false on Android without asking', async () => {
    const original = Platform.OS;
    Platform.OS = 'android';
    try {
      expect(await isAppleSignInAvailable()).toBe(false);
    } finally {
      Platform.OS = original;
    }
  });
});

describe('signInWith apple', () => {
  it('sends Apple the hashed nonce and Supabase the raw one', async () => {
    const { auth } = createFakeAuth();
    appleSignIn.mockResolvedValue({
      identityToken: 'apple-id-token',
    } as AppleAuthentication.AppleAuthenticationCredential);

    await expect(signInWith('apple', auth, config)).resolves.toBe('signed-in');

    expect(appleSignIn).toHaveBeenCalledWith({ requestedScopes: [1], nonce: 'hashed-nonce' });
    expect(auth.signInWithIdToken).toHaveBeenCalledWith({
      provider: 'apple',
      token: 'apple-id-token',
      nonce: 'raw-nonce',
    });
  });

  it('treats closing the Apple sheet as a cancel, not an error', async () => {
    const { auth } = createFakeAuth();
    appleSignIn.mockRejectedValue(Object.assign(new Error('canceled'), { code: 'ERR_REQUEST_CANCELED' }));

    await expect(signInWith('apple', auth, config)).resolves.toBe('cancelled');
    expect(auth.signInWithIdToken).not.toHaveBeenCalled();
  });

  it.each([
    ['Apple fails', () => appleSignIn.mockRejectedValue(new Error('boom'))],
    ['Apple fails with a non-error', () => appleSignIn.mockRejectedValue('boom')],
    [
      'Apple returns no token',
      () => appleSignIn.mockResolvedValue({ identityToken: null } as AppleAuthentication.AppleAuthenticationCredential),
    ],
  ])('throws a SignInError when %s', async (_case, arrange) => {
    const { auth } = createFakeAuth();
    arrange();

    await expect(signInWith('apple', auth, config)).rejects.toThrow(SignInError);
  });

  it('throws a SignInError, without the provider error, when Supabase rejects the token', async () => {
    const { auth } = createFakeAuth();
    appleSignIn.mockResolvedValue({
      identityToken: 'apple-id-token',
    } as AppleAuthentication.AppleAuthenticationCredential);
    auth.signInWithIdToken.mockResolvedValue({
      data: { user: null, session: null },
      error: new Error('someone@example.com is banned'),
    } as never);

    const error: unknown = await signInWith('apple', auth, config).catch((e: unknown) => e);

    expect(error).toBeInstanceOf(SignInError);
    expect((error as Error).message).toBe('Sign-in with apple failed');
    expect((error as Error).cause).toBeUndefined();
  });
});

describe('signInWith google on iOS', () => {
  it('never reuses a saved sign-in, whose token lacks the nonce, and clears it afterwards', async () => {
    const { auth } = createFakeAuth();
    google.signIn.mockClear();
    google.signOut.mockClear();
    google.createAccount.mockResolvedValue(success as never);

    await expect(signInWith('google', auth, config)).resolves.toBe('signed-in');

    expect(google.signIn.mock.calls).toHaveLength(0);
    expect(google.signOut.mock.calls).toHaveLength(1);
  });

  it('still signs in if clearing the saved Google session fails', async () => {
    const { auth } = createFakeAuth();
    google.createAccount.mockResolvedValue(success as never);
    google.signOut.mockRejectedValueOnce(new Error('x'));

    await expect(signInWith('google', auth, config)).resolves.toBe('signed-in');
  });
});

describe('signInWith google on Android', () => {
  const original = Platform.OS;
  beforeEach(() => {
    Platform.OS = 'android';
  });
  afterEach(() => {
    Platform.OS = original;
  });

  it('uses a saved account, with the hashed nonce, and gives Supabase the raw one', async () => {
    const { auth } = createFakeAuth();
    google.signIn.mockResolvedValue(success as never);

    await expect(signInWith('google', auth, config)).resolves.toBe('signed-in');

    expect(google.configure.mock.lastCall?.[0]).toEqual({
      webClientId: 'web-id',
      iosClientId: 'ios-id',
      nonce: 'hashed-nonce',
    });
    expect(auth.signInWithIdToken).toHaveBeenCalledWith({
      provider: 'google',
      token: 'google-id-token',
      nonce: 'raw-nonce',
    });
  });

  it('falls back to the account picker, then to Google sign-in', async () => {
    const { auth } = createFakeAuth();
    google.signIn.mockResolvedValue(noSaved as never);
    google.createAccount.mockResolvedValue(noSaved as never);
    google.presentExplicitSignIn.mockResolvedValue(success as never);

    await expect(signInWith('google', auth, { googleWebClientId: 'web-id' })).resolves.toBe('signed-in');

    expect(google.configure.mock.lastCall?.[0]).toEqual({
      webClientId: 'web-id',
      iosClientId: null,
      nonce: 'hashed-nonce',
    });
    expect(google.presentExplicitSignIn.mock.calls).toHaveLength(1);
  });

  it('treats a cancelled response or a cancel error as a cancel', async () => {
    const { auth } = createFakeAuth();
    google.signIn.mockResolvedValue({ type: 'cancelled', data: null } as never);
    await expect(signInWith('google', auth, config)).resolves.toBe('cancelled');

    google.signIn.mockRejectedValue({ code: 'SIGN_IN_CANCELLED' });
    await expect(signInWith('google', auth, config)).resolves.toBe('cancelled');
    expect(auth.signInWithIdToken).not.toHaveBeenCalled();
  });

  it.each<[string, AuthConfig, () => void]>([
    ['the web client ID is missing', {}, () => undefined],
    [
      'Google throws',
      config,
      () => {
        google.signIn.mockRejectedValue({ code: 'DEVELOPER_ERROR' });
      },
    ],
    [
      'there is still no account',
      config,
      () => {
        google.signIn.mockResolvedValue(noSaved as never);
      },
    ],
  ])('throws a SignInError when %s', async (_case, cfg, arrange) => {
    const { auth } = createFakeAuth();
    google.createAccount.mockResolvedValue(noSaved as never);
    google.presentExplicitSignIn.mockResolvedValue(noSaved as never);
    arrange();

    await expect(signInWith('google', auth, cfg)).rejects.toThrow(SignInError);
  });

  it('throws a SignInError when Supabase rejects the token', async () => {
    const { auth } = createFakeAuth();
    google.signIn.mockResolvedValue(success as never);
    auth.signInWithIdToken.mockResolvedValue({
      data: { user: null, session: null },
      error: new Error('nope'),
    } as never);

    await expect(signInWith('google', auth, config)).rejects.toThrow(SignInError);
  });
});
