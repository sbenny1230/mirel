// The unsubscribe-reminders Edge Function, minus its Deno wiring (see
// index.ts). The link in every reminder email points here with the user's id
// and a signed token. A valid token turns email reminders off for that user,
// with no login. Mail clients that support one-click unsubscribe (RFC 8058)
// POST to the same URL.

import { isUuid, signUnsubscribeToken, verifyUnsubscribeToken } from '../_shared/unsubscribe-token.ts';

export interface UnsubscribeDeps {
  signingSecret: string;
  subtle: SubtleCrypto;
  unsubscribe: (userId: string) => Promise<void>;
  log: (message: string) => void;
}

export const UNSUBSCRIBED_MESSAGE =
  "You're unsubscribed from Mirel reminder emails. You can turn them back on in the app's settings.";
export const INVALID_LINK_MESSAGE = 'This unsubscribe link is not valid. You can turn reminder emails off in the app.';

function text(status: number, body: string): Response {
  return new Response(body, {
    status,
    headers: {
      'Content-Type': 'text/plain; charset=utf-8',
      'Cache-Control': 'no-store',
      'Referrer-Policy': 'no-referrer',
    },
  });
}

export function createUnsubscribeHandler(deps: UnsubscribeDeps): (request: Request) => Promise<Response> {
  return async (request) => {
    if (request.method !== 'GET' && request.method !== 'POST') {
      return text(405, 'Method not allowed.');
    }
    const params = new URL(request.url).searchParams;
    const userId = params.get('u') ?? '';
    const token = params.get('t') ?? '';
    if (!isUuid(userId) || !(await verifyUnsubscribeToken(deps.signingSecret, userId, token, deps.subtle))) {
      return text(400, INVALID_LINK_MESSAGE);
    }
    try {
      await deps.unsubscribe(userId.toLowerCase());
    } catch {
      deps.log('unsubscribe-reminders: database update failed');
      return text(500, 'Something went wrong. Please try again later.');
    }
    return text(200, UNSUBSCRIBED_MESSAGE);
  };
}

/** Builds the link that goes into each email. */
export async function buildUnsubscribeUrl(
  functionsBaseUrl: string,
  signingSecret: string,
  userId: string,
  subtle: SubtleCrypto,
): Promise<string> {
  const url = new URL(`${functionsBaseUrl}/functions/v1/unsubscribe-reminders`);
  url.searchParams.set('u', userId);
  url.searchParams.set('t', await signUnsubscribeToken(signingSecret, userId, subtle));
  return url.toString();
}
