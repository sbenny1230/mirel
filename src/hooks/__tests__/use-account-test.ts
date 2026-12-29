import { accountFor, GUEST_USER_ID, SIGN_IN_REQUIRED } from '../use-account';

jest.mock('@/lib/supabase', () => ({ supabase: { auth: {} } }));
jest.mock('expo-sqlite/localStorage/install', () => ({}));

describe('accountFor', () => {
  it('waits while the stored session is checked', () => {
    expect(accountFor({ status: 'loading' })).toEqual({ status: 'loading' });
  });

  it('uses the signed-in account, with sync', () => {
    expect(accountFor({ status: 'signed-in', userId: 'user-1' })).toEqual({
      status: 'ready',
      userId: 'user-1',
      localOnly: false,
    });
  });

  it('lets someone signed out in as a guest on this device while sign-in is off', () => {
    expect(SIGN_IN_REQUIRED).toBe(false);
    expect(accountFor({ status: 'signed-out' })).toEqual({ status: 'ready', userId: GUEST_USER_ID, localOnly: true });
    // The on-device database only opens for a UUID.
    expect(GUEST_USER_ID).toMatch(/^[0-9a-f-]{36}$/);
  });

  it('sends someone signed out to sign in once sign-in is required', () => {
    expect(accountFor({ status: 'signed-out' }, true)).toEqual({ status: 'none' });
  });
});
