/**
 * @jest-environment node
 */
import { webcrypto } from 'node:crypto';

import { isUuid, signUnsubscribeToken, verifyUnsubscribeToken } from '../unsubscribe-token.ts';

const subtle = webcrypto.subtle as SubtleCrypto;
const USER = '6f1c2b0e-3d4a-4f5b-8c6d-7e8f9a0b1c2d';
const OTHER_USER = '0a1b2c3d-4e5f-4a6b-8c7d-9e0f1a2b3c4d';

function randomSecret(): string {
  return Buffer.from(webcrypto.getRandomValues(new Uint8Array(32))).toString('base64');
}

describe('unsubscribe tokens', () => {
  const signingSecret = randomSecret();

  it('verifies a token signed for the same user', async () => {
    const token = await signUnsubscribeToken(signingSecret, USER, subtle);
    expect(token).toMatch(/^[\w-]{43}$/);
    await expect(verifyUnsubscribeToken(signingSecret, USER, token, subtle)).resolves.toBe(true);
  });

  it('treats user ids case-insensitively', async () => {
    const token = await signUnsubscribeToken(signingSecret, USER.toUpperCase(), subtle);
    await expect(verifyUnsubscribeToken(signingSecret, USER, token, subtle)).resolves.toBe(true);
  });

  it('rejects a token for another user', async () => {
    const token = await signUnsubscribeToken(signingSecret, USER, subtle);
    await expect(verifyUnsubscribeToken(signingSecret, OTHER_USER, token, subtle)).resolves.toBe(false);
  });

  it('rejects a token signed with another secret', async () => {
    const token = await signUnsubscribeToken(randomSecret(), USER, subtle);
    await expect(verifyUnsubscribeToken(signingSecret, USER, token, subtle)).resolves.toBe(false);
  });

  it('rejects a tampered token', async () => {
    const token = await signUnsubscribeToken(signingSecret, USER, subtle);
    const tampered = (token.startsWith('A') ? 'B' : 'A') + token.slice(1);
    await expect(verifyUnsubscribeToken(signingSecret, USER, tampered, subtle)).resolves.toBe(false);
  });

  it.each([
    ['empty', ''],
    ['not base64url', 'not a token!'],
    ['too short', 'AAAA'],
    ['bad padding', 'A'],
  ])('rejects a malformed token (%s)', async (_label, token) => {
    await expect(verifyUnsubscribeToken(signingSecret, USER, token, subtle)).resolves.toBe(false);
  });

  it('rejects a malformed user id without checking the token', async () => {
    const token = await signUnsubscribeToken(signingSecret, USER, subtle);
    await expect(verifyUnsubscribeToken(signingSecret, 'not-a-uuid', token, subtle)).resolves.toBe(false);
  });

  it('refuses to sign for a malformed user id', async () => {
    await expect(signUnsubscribeToken(signingSecret, 'nope', subtle)).rejects.toThrow('invalid user id');
  });

  it('refuses a short signing secret', async () => {
    await expect(signUnsubscribeToken('short', USER, subtle)).rejects.toThrow('too short');
  });

  it('recognises UUIDs', () => {
    expect(isUuid(USER)).toBe(true);
    expect(isUuid(`${USER}x`)).toBe(false);
  });
});
