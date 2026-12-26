import { createFakeAuth } from '../../../../test/fake-auth';
import { SignInError } from '../errors';
import { isAppleSignInAvailable, signInWith } from '../sign-in.web';

describe('web sign-in', () => {
  it('always offers Apple', async () => {
    expect(await isAppleSignInAvailable()).toBe(true);
  });

  it('redirects to the provider, asking Supabase to come back to the callback route', async () => {
    const { auth } = createFakeAuth();

    await expect(signInWith('google', auth, {}, 'https://app.example')).resolves.toBe('redirecting');

    expect(auth.signInWithOAuth).toHaveBeenCalledWith({
      provider: 'google',
      options: { redirectTo: 'https://app.example/auth/callback' },
    });
  });

  it('uses the page origin by default', async () => {
    const { auth } = createFakeAuth();
    const original = globalThis.location;
    Object.defineProperty(globalThis, 'location', { value: { origin: 'https://mirel.test' }, configurable: true });
    try {
      await signInWith('apple', auth, {});
    } finally {
      Object.defineProperty(globalThis, 'location', { value: original, configurable: true });
    }

    expect(auth.signInWithOAuth).toHaveBeenCalledWith({
      provider: 'apple',
      options: { redirectTo: 'https://mirel.test/auth/callback' },
    });
  });

  it('throws a SignInError if Supabase cannot start the redirect', async () => {
    const { auth } = createFakeAuth();
    auth.signInWithOAuth.mockResolvedValue({ data: { provider: 'apple', url: null }, error: new Error('x') } as never);

    await expect(signInWith('apple', auth, {}, 'https://app.example')).rejects.toThrow(SignInError);
  });
});
