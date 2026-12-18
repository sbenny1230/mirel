/**
 * @jest-environment node
 */
import { webcrypto } from 'node:crypto';

import {
  buildReminderEmail,
  createResendSender,
  createSendRemindersHandler,
  parseDueUsers,
  REMINDER_SUBJECT,
  type DueUser,
  type ReminderEmail,
  type SendRemindersDeps,
} from '../handler.ts';

const NOW = Date.UTC(2026, 11, 10, 8, 0, 0);
const serviceKey = `sb_secret_${Buffer.from(webcrypto.getRandomValues(new Uint8Array(24))).toString('hex')}`;

function user(n: number): DueUser {
  return { userId: `00000000-0000-4000-8000-${String(n).padStart(12, '0')}`, email: `user${String(n)}@example.test` };
}

function request(options: { method?: string; apikey?: string } = {}): Request {
  const headers = new Headers();
  if (options.apikey !== undefined) headers.set('apikey', options.apikey);
  return new Request('https://project.example/functions/v1/send-reminders', {
    method: options.method ?? 'POST',
    headers,
  });
}

/** A fake database: hands out each queued user once, in batches. */
function setup(queue: DueUser[], overrides: Partial<SendRemindersDeps> = {}) {
  const pending = [...queue];
  const sent: ReminderEmail[] = [];
  const released: string[] = [];
  const logs: string[] = [];
  let clock = NOW;
  const deps: SendRemindersDeps = {
    serviceKeys: [serviceKey],
    claimDue: (limit) => Promise.resolve(pending.splice(0, limit)),
    releaseClaim: (userId) => {
      released.push(userId);
      return Promise.resolve();
    },
    sendEmail: (email) => {
      sent.push(email);
      return Promise.resolve();
    },
    unsubscribeUrl: (userId) => Promise.resolve(`https://project.example/unsub?u=${userId}`),
    now: () => clock,
    sleep: (ms) => {
      clock += ms;
      return Promise.resolve();
    },
    log: (message) => logs.push(message),
    batchSize: 2,
    ...overrides,
  };
  return { deps, sent, released, logs, advance: (ms: number) => (clock += ms) };
}

describe('send-reminders handler', () => {
  it('rejects anything but POST', async () => {
    const { deps } = setup([]);
    const response = await createSendRemindersHandler(deps)(request({ method: 'GET', apikey: serviceKey }));
    expect(response.status).toBe(405);
  });

  it('rejects callers without the secret key', async () => {
    const claimDue = jest.fn(() => Promise.resolve([]));
    const { deps } = setup([], { claimDue });
    const handler = createSendRemindersHandler(deps);
    expect((await handler(request())).status).toBe(401);
    expect((await handler(request({ apikey: `${serviceKey}-wrong` }))).status).toBe(401);
    expect(claimDue).not.toHaveBeenCalled();
  });

  it('sends one generic email to every due user, across batches, pacing the sends', async () => {
    const sleep = jest.fn(() => Promise.resolve());
    const { deps, sent, released, logs } = setup([user(1), user(2), user(3)], { sleep, sendIntervalMs: 250 });
    const response = await createSendRemindersHandler(deps)(request({ apikey: serviceKey }));

    expect(response.status).toBe(200);
    await expect(response.json()).resolves.toEqual({ sent: 3, deferred: 0 });
    expect(sent.map((email) => email.to)).toEqual(['user1@example.test', 'user2@example.test', 'user3@example.test']);
    expect(sent[0]?.subject).toBe(REMINDER_SUBJECT);
    expect(sent[0]?.idempotencyKey).toBe(`mirel-reminder-${user(1).userId}-2026-12-10`);
    expect(sleep).toHaveBeenCalledTimes(2);
    expect(sleep).toHaveBeenCalledWith(250);
    expect(released).toEqual([]);
    // Counts only: no addresses or ids in the logs.
    expect(logs).toEqual(['send-reminders: sent 3, deferred 0, release errors 0']);
  });

  it('succeeds with nothing to do', async () => {
    const { deps, sent } = setup([]);
    const response = await createSendRemindersHandler(deps)(request({ apikey: serviceKey }));
    await expect(response.json()).resolves.toEqual({ sent: 0, deferred: 0 });
    expect(sent).toEqual([]);
  });

  it('releases the claim for users whose email failed, after the run', async () => {
    const claimDue = jest.fn<Promise<DueUser[]>, [number]>();
    claimDue.mockResolvedValueOnce([user(1), user(2)]).mockResolvedValueOnce([]);
    const releaseOrder: string[] = [];
    const { deps } = setup([], {
      claimDue: (limit) => {
        releaseOrder.push('claim');
        return claimDue(limit);
      },
      sendEmail: (email) =>
        email.to === user(1).email ? Promise.reject(new Error('resend failed')) : Promise.resolve(),
      releaseClaim: (userId) => {
        releaseOrder.push(`release ${userId}`);
        return Promise.resolve();
      },
    });
    const response = await createSendRemindersHandler(deps)(request({ apikey: serviceKey }));
    await expect(response.json()).resolves.toEqual({ sent: 1, deferred: 1 });
    expect(releaseOrder).toEqual(['claim', 'claim', `release ${user(1).userId}`]);
  });

  it('defers users left in a batch when the time budget runs out', async () => {
    const { deps, sent, released } = setup([user(1), user(2), user(3)], {
      budgetMs: 1000,
      sendIntervalMs: 600,
      batchSize: 3,
    });
    const response = await createSendRemindersHandler(deps)(request({ apikey: serviceKey }));
    await expect(response.json()).resolves.toEqual({ sent: 2, deferred: 1 });
    expect(sent).toHaveLength(2);
    expect(released).toEqual([user(3).userId]);
  });

  it('stops claiming once the time budget is used up', async () => {
    const claimDue = jest.fn((limit: number) => Promise.resolve([user(limit)]));
    const { deps, released } = setup([], { claimDue, budgetMs: 1000, sendIntervalMs: 600, batchSize: 1 });
    const response = await createSendRemindersHandler(deps)(request({ apikey: serviceKey }));
    await expect(response.json()).resolves.toEqual({ sent: 2, deferred: 1 });
    expect(claimDue).toHaveBeenCalledTimes(3);
    expect(released).toHaveLength(1);
  });

  it('returns 500 and still releases failed users when claiming fails', async () => {
    const claimDue = jest.fn<Promise<DueUser[]>, [number]>();
    claimDue.mockResolvedValueOnce([user(1)]).mockRejectedValueOnce(new Error('db down'));
    const { deps, released, logs } = setup([], {
      claimDue,
      sendEmail: () => Promise.reject(new Error('resend failed')),
    });
    const response = await createSendRemindersHandler(deps)(request({ apikey: serviceKey }));
    expect(response.status).toBe(500);
    await expect(response.json()).resolves.toEqual({ error: 'claim failed', sent: 0, deferred: 1 });
    expect(released).toEqual([user(1).userId]);
    expect(logs).toEqual(['send-reminders: sent 0, deferred 1, release errors 0, claim failed']);
  });

  it('counts release errors without failing the run', async () => {
    const { deps, logs } = setup([user(1)], {
      sendEmail: () => Promise.reject(new Error('resend failed')),
      releaseClaim: () => Promise.reject(new Error('db down')),
    });
    const response = await createSendRemindersHandler(deps)(request({ apikey: serviceKey }));
    expect(response.status).toBe(200);
    expect(logs).toEqual(['send-reminders: sent 0, deferred 1, release errors 1']);
  });
});

describe('buildReminderEmail', () => {
  it('is generic and links to the unsubscribe URL', () => {
    const email = buildReminderEmail(user(7), 'https://x.example/u?a=1&b="2"', '2026-12-10');
    expect(email.to).toBe('user7@example.test');
    expect(email.text).toContain('You have a reminder in Mirel. Open the app to see it.');
    expect(email.text).toContain('https://x.example/u?a=1&b="2"');
    expect(email.html).toContain('href="https://x.example/u?a=1&amp;b=&quot;2&quot;"');
    expect(email.unsubscribeUrl).toBe('https://x.example/u?a=1&b="2"');
  });
});

describe('parseDueUsers', () => {
  it('maps database rows', () => {
    expect(parseDueUsers([{ user_id: 'id-1', email: 'a@example.test' }])).toEqual([
      { userId: 'id-1', email: 'a@example.test' },
    ]);
  });

  it('rejects unexpected shapes', () => {
    expect(() => parseDueUsers(null)).toThrow('unexpected claim_due_reminders response');
    expect(() => parseDueUsers([{ user_id: 'id-1' }])).toThrow('unexpected claim_due_reminders row');
    expect(() => parseDueUsers([null])).toThrow('unexpected claim_due_reminders row');
  });
});

describe('createResendSender', () => {
  const resendKey = `re_${Buffer.from(webcrypto.getRandomValues(new Uint8Array(16))).toString('hex')}`;
  const email = buildReminderEmail(user(1), 'https://project.example/unsub', '2026-12-10');

  it('posts the email to Resend with unsubscribe headers and an idempotency key', async () => {
    const fetchMock = jest.fn<Promise<Response>, Parameters<typeof fetch>>(() =>
      Promise.resolve(new Response('{"id":"1"}', { status: 200 })),
    );
    await createResendSender(resendKey, 'Mirel <reminders@example.test>', fetchMock)(email);

    const [url, init] = fetchMock.mock.calls[0] ?? [];
    expect(url).toBe('https://api.resend.com/emails');
    expect(init?.headers).toEqual({
      Authorization: `Bearer ${resendKey}`,
      'Content-Type': 'application/json',
      'Idempotency-Key': email.idempotencyKey,
    });
    expect(typeof init?.body).toBe('string');
    expect(JSON.parse(init?.body as string)).toEqual({
      from: 'Mirel <reminders@example.test>',
      to: ['user1@example.test'],
      subject: REMINDER_SUBJECT,
      text: email.text,
      html: email.html,
      headers: {
        'List-Unsubscribe': '<https://project.example/unsub>',
        'List-Unsubscribe-Post': 'List-Unsubscribe=One-Click',
      },
    });
  });

  it('throws on an error response', async () => {
    const fetchMock = jest.fn<Promise<Response>, Parameters<typeof fetch>>(() =>
      Promise.resolve(new Response('rate limited', { status: 429 })),
    );
    await expect(createResendSender(resendKey, 'x@example.test', fetchMock)(email)).rejects.toThrow(
      'resend failed with status 429',
    );
  });
});
