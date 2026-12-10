// Edge Function entry point (Deno). The logic lives in handler.ts.
//
// Environment: SUPABASE_URL and SUPABASE_SECRET_KEYS (or the legacy
// SUPABASE_SERVICE_ROLE_KEY) are provided by Supabase. The owner sets
// RESEND_API_KEY, REMINDER_EMAIL_FROM and REMINDER_UNSUBSCRIBE_SECRET with
// `supabase secrets set`. See the README.

import { deno, env, requireEnv } from '../_shared/deno.ts';
import { callRpc, readServiceKeys } from '../_shared/service.ts';
import { buildUnsubscribeUrl } from '../unsubscribe-reminders/handler.ts';
import { createResendSender, createSendRemindersHandler, parseDueUsers } from './handler.ts';

const supabaseUrl = requireEnv('SUPABASE_URL');
const serviceKeys = readServiceKeys(env);
const serviceKey = serviceKeys[0];
if (!serviceKey) throw new Error('missing Supabase secret key');
const service = { url: supabaseUrl, serviceKey, fetch };
const resendApiKey = requireEnv('RESEND_API_KEY');
const from = requireEnv('REMINDER_EMAIL_FROM');
const unsubscribeSecret = requireEnv('REMINDER_UNSUBSCRIBE_SECRET');

deno.serve(
  createSendRemindersHandler({
    serviceKeys,
    claimDue: async (limit) => parseDueUsers(await callRpc(service, 'claim_due_reminders', { p_limit: limit })),
    releaseClaim: async (userId) => {
      await callRpc(service, 'release_reminder_claim', { p_user_id: userId });
    },
    sendEmail: createResendSender(resendApiKey, from, fetch),
    unsubscribeUrl: (userId) => buildUnsubscribeUrl(supabaseUrl, unsubscribeSecret, userId, crypto.subtle),
    now: () => Date.now(),
    sleep: (ms) =>
      new Promise((resolve) => {
        setTimeout(resolve, ms);
      }),
    // Counts only, never addresses or ids. warn, because the lint rules allow only warn and error.
    log: (message) => {
      console.warn(message);
    },
  }),
);
