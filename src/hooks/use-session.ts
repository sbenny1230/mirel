import { use } from 'react';

import { SessionContext, type SessionContextValue } from '@/components/session-provider';

/** The current sign-in state and the auth client. Use inside <SessionProvider>. */
export function useSession(): SessionContextValue {
  const value = use(SessionContext);
  if (!value) throw new Error('useSession must be used inside <SessionProvider>');
  return value;
}
