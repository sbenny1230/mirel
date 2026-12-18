// Edge Function entry point (Deno). The logic lives in handler.ts.
// Deployed with verify_jwt = false (see supabase/config.toml): the link in the
// email works without a login, and the signed token is the authorization.

import { deno, env, requireEnv } from '../_shared/deno.ts';
import { callRpc, readServiceKeys } from '../_shared/service.ts';
import { createUnsubscribeHandler } from './handler.ts';

const serviceKey = readServiceKeys(env)[0];
if (!serviceKey) throw new Error('missing Supabase secret key');
const service = { url: requireEnv('SUPABASE_URL'), serviceKey, fetch };

deno.serve(
  createUnsubscribeHandler({
    signingSecret: requireEnv('REMINDER_UNSUBSCRIBE_SECRET'),
    subtle: crypto.subtle,
    unsubscribe: async (userId) => {
      await callRpc(service, 'unsubscribe_email_reminders', { p_user_id: userId });
    },
    log: (message) => {
      console.error(message);
    },
  }),
);
