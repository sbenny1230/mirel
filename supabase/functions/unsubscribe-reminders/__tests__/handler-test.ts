/**
 * @jest-environment node
 */
import { webcrypto } from 'node:crypto';

import { signUnsubscribeToken } from '../../_shared/unsubscribe-token.ts';
import {
  buildUnsubscribeUrl,
  createUnsubscribeHandler,
  INVALID_LINK_MESSAGE,
  UNSUBSCRIBED_MESSAGE,
  type UnsubscribeDeps,
} from '../handler.ts';

const subtle = webcrypto.subtle as SubtleCrypto;
const signingSecret = Buffer.from(webcrypto.getRandomValues(new Uint8Array(32))).toString('base64');
const USER = '6f1c2b0e-3d4a-4f5b-8c6d-7e8f9a0b1c2d';
const BASE = 'https://project.example';

function setup(overrides: Partial<UnsubscribeDeps> = {}) {
  const unsubscribe = jest.fn((_userId: string) => Promise.resolve());
  const logs: string[] = [];
  const handler = createUnsubscribeHandler({
    signingSecret,
    subtle,
    unsubscribe,
    log: (message) => logs.push(message),
    ...overrides,
  });
  return { handler, unsubscribe, logs };
}

describe('unsubscribe-reminders handler', () => {
  it('turns reminders off for a valid link (GET)', async () => {
    const { handler, unsubscribe } = setup();
    const url = await buildUnsubscribeUrl(BASE, signingSecret, USER, subtle);
    expect(url.startsWith(`${BASE}/functions/v1/unsubscribe-reminders?u=${USER}&t=`)).toBe(true);

    const response = await handler(new Request(url));
    expect(response.status).toBe(200);
    expect(response.headers.get('Content-Type')).toBe('text/plain; charset=utf-8');
    expect(response.headers.get('Cache-Control')).toBe('no-store');
    await expect(response.text()).resolves.toBe(UNSUBSCRIBED_MESSAGE);
    expect(unsubscribe).toHaveBeenCalledWith(USER);
  });

  it('supports one-click unsubscribe (POST) and normalises the id', async () => {
    const { handler, unsubscribe } = setup();
    const url = await buildUnsubscribeUrl(BASE, signingSecret, USER.toUpperCase(), subtle);
    const response = await handler(new Request(url, { method: 'POST', body: 'List-Unsubscribe=One-Click' }));
    expect(response.status).toBe(200);
    expect(unsubscribe).toHaveBeenCalledWith(USER);
  });

  it.each([
    ['no parameters', `${BASE}/functions/v1/unsubscribe-reminders`],
    ['a malformed user id', `${BASE}/functions/v1/unsubscribe-reminders?u=nope&t=abc`],
    ['a wrong token', `${BASE}/functions/v1/unsubscribe-reminders?u=${USER}&t=${'A'.repeat(43)}`],
  ])('rejects %s without touching the database', async (_label, url) => {
    const { handler, unsubscribe } = setup();
    const response = await handler(new Request(url));
    expect(response.status).toBe(400);
    await expect(response.text()).resolves.toBe(INVALID_LINK_MESSAGE);
    expect(unsubscribe).not.toHaveBeenCalled();
  });

  it("rejects a token signed for someone else's id", async () => {
    const { handler, unsubscribe } = setup();
    const token = await signUnsubscribeToken(signingSecret, '0a1b2c3d-4e5f-4a6b-8c7d-9e0f1a2b3c4d', subtle);
    const response = await handler(new Request(`${BASE}/x?u=${USER}&t=${token}`));
    expect(response.status).toBe(400);
    expect(unsubscribe).not.toHaveBeenCalled();
  });

  it('rejects other methods', async () => {
    const { handler } = setup();
    const response = await handler(new Request(`${BASE}/x`, { method: 'DELETE' }));
    expect(response.status).toBe(405);
  });

  it('returns 500 with a generic log line when the database call fails', async () => {
    const { handler, logs } = setup({ unsubscribe: () => Promise.reject(new Error('db down')) });
    const response = await handler(new Request(await buildUnsubscribeUrl(BASE, signingSecret, USER, subtle)));
    expect(response.status).toBe(500);
    expect(logs).toEqual(['unsubscribe-reminders: database update failed']);
  });
});
