// The send-reminders Edge Function, minus its Deno wiring (see index.ts), so
// it can be unit tested with Jest.
//
// Called by pg_cron (see the schedule migration) with the project's secret
// key. Claims today's due users in small batches, sends each one a generic
// email through Resend, and releases the claim for anyone whose email failed
// so a later run the same day retries them. Logs counts only, never email
// addresses or user ids.

import { hasServiceKey } from '../_shared/service.ts';

export interface DueUser {
  userId: string;
  email: string;
}

export interface ReminderEmail {
  to: string;
  subject: string;
  text: string;
  html: string;
  unsubscribeUrl: string;
  /** Same value for the same user on the same day, so retries don't double-send. */
  idempotencyKey: string;
}

export interface SendRemindersDeps {
  serviceKeys: readonly string[];
  claimDue: (limit: number) => Promise<DueUser[]>;
  releaseClaim: (userId: string) => Promise<void>;
  sendEmail: (email: ReminderEmail) => Promise<void>;
  unsubscribeUrl: (userId: string) => Promise<string>;
  now: () => number;
  sleep: (ms: number) => Promise<void>;
  log: (message: string) => void;
  /** Stop claiming new users after this long, to finish inside the function's time limit. */
  budgetMs?: number;
  batchSize?: number;
  /** Pause between emails, to stay under Resend's rate limit. */
  sendIntervalMs?: number;
}

const DEFAULT_BUDGET_MS = 100_000;
const DEFAULT_BATCH_SIZE = 10;
const DEFAULT_SEND_INTERVAL_MS = 600;

export const REMINDER_SUBJECT = 'You have a reminder in Mirel';

const HTML_ENTITIES: Readonly<Record<string, string>> = {
  '&': '&amp;',
  '<': '&lt;',
  '>': '&gt;',
  '"': '&quot;',
  "'": '&#39;',
};

/** Escapes all five HTML-special characters in one pass, for use inside a double-quoted attribute. */
function escapeHtml(value: string): string {
  return value.replace(/[&<>"']/g, (ch) => HTML_ENTITIES[ch] ?? ch);
}

/** The generic email body. It must never say who or what the reminder is for. */
export function buildReminderEmail(user: DueUser, unsubscribeUrl: string, day: string): ReminderEmail {
  const text = [
    'You have a reminder in Mirel. Open the app to see it.',
    '',
    `Don't want these emails? Unsubscribe: ${unsubscribeUrl}`,
  ].join('\n');
  const html = [
    '<p>You have a reminder in Mirel. Open the app to see it.</p>',
    `<p style="font-size:12px;color:#555">Don't want these emails? <a href="${escapeHtml(unsubscribeUrl)}">Unsubscribe</a>.</p>`,
  ].join('\n');
  return {
    to: user.email,
    subject: REMINDER_SUBJECT,
    text,
    html,
    unsubscribeUrl,
    idempotencyKey: `mirel-reminder-${user.userId}-${day}`,
  };
}

/** Validates the rows returned by claim_due_reminders(). */
export function parseDueUsers(value: unknown): DueUser[] {
  if (!Array.isArray(value)) throw new Error('unexpected claim_due_reminders response');
  return value.map((row: unknown) => {
    const record = (row ?? {}) as Record<string, unknown>;
    const userId = record.user_id;
    const email = record.email;
    if (typeof userId !== 'string' || typeof email !== 'string') {
      throw new Error('unexpected claim_due_reminders row');
    }
    return { userId, email };
  });
}

function json(status: number, body: Record<string, unknown>): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' },
  });
}

interface RunState {
  sent: number;
  /** Released at the end, not right away, so this run doesn't claim them again. */
  toRelease: string[];
}

async function sendOne(deps: SendRemindersDeps, user: DueUser, day: string, state: RunState): Promise<void> {
  try {
    const url = await deps.unsubscribeUrl(user.userId);
    await deps.sendEmail(buildReminderEmail(user, url, day));
    state.sent++;
  } catch {
    state.toRelease.push(user.userId);
  }
}

/** Claims and sends batches until nobody is due or the time budget runs out. Throws if claiming fails. */
async function sendDue(deps: SendRemindersDeps, started: number, state: RunState): Promise<void> {
  const budgetMs = deps.budgetMs ?? DEFAULT_BUDGET_MS;
  const batchSize = deps.batchSize ?? DEFAULT_BATCH_SIZE;
  const sendIntervalMs = deps.sendIntervalMs ?? DEFAULT_SEND_INTERVAL_MS;
  const day = new Date(started).toISOString().slice(0, 10);
  let wait = 0;
  let outOfTime = false;

  while (!outOfTime) {
    const batch = await deps.claimDue(batchSize);
    if (batch.length === 0) return;
    for (const user of batch) {
      // Leave the rest of the batch for a later run rather than overrunning.
      outOfTime ||= deps.now() - started + wait >= budgetMs;
      if (outOfTime) {
        state.toRelease.push(user.userId);
        continue;
      }
      if (wait > 0) await deps.sleep(wait);
      wait = sendIntervalMs;
      await sendOne(deps, user, day, state);
    }
  }
}

export function createSendRemindersHandler(deps: SendRemindersDeps): (request: Request) => Promise<Response> {
  return async (request) => {
    if (request.method !== 'POST') return json(405, { error: 'method not allowed' });
    if (!hasServiceKey(request, deps.serviceKeys)) return json(401, { error: 'unauthorized' });

    const state: RunState = { sent: 0, toRelease: [] };
    let claimFailed = false;
    try {
      await sendDue(deps, deps.now(), state);
    } catch {
      claimFailed = true;
    }

    const releaseFailures = await releaseAll(deps, state.toRelease);
    deps.log(
      `send-reminders: sent ${String(state.sent)}, deferred ${String(state.toRelease.length)}, ` +
        `release errors ${String(releaseFailures)}${claimFailed ? ', claim failed' : ''}`,
    );
    const body = { sent: state.sent, deferred: state.toRelease.length };
    return claimFailed ? json(500, { error: 'claim failed', ...body }) : json(200, body);
  };
}

async function releaseAll(deps: SendRemindersDeps, userIds: readonly string[]): Promise<number> {
  let failures = 0;
  for (const userId of userIds) {
    try {
      await deps.releaseClaim(userId);
    } catch {
      failures++;
    }
  }
  return failures;
}

/** Sends one email through the Resend HTTP API. */
export function createResendSender(
  apiKey: string,
  from: string,
  fetchFn: typeof fetch,
): (email: ReminderEmail) => Promise<void> {
  return async (email) => {
    const response = await fetchFn('https://api.resend.com/emails', {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${apiKey}`,
        'Content-Type': 'application/json',
        'Idempotency-Key': email.idempotencyKey,
      },
      body: JSON.stringify({
        from,
        to: [email.to],
        subject: email.subject,
        text: email.text,
        html: email.html,
        headers: {
          'List-Unsubscribe': `<${email.unsubscribeUrl}>`,
          'List-Unsubscribe-Post': 'List-Unsubscribe=One-Click',
        },
      }),
    });
    if (!response.ok) {
      throw new Error(`resend failed with status ${String(response.status)}`);
    }
  };
}
