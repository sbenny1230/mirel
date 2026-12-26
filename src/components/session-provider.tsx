import { createContext, useEffect, useMemo, useState, type ReactNode } from 'react';

import type { AuthClient } from '@/lib/auth';
// Not through the barrel, so screens that only need the session don't load the native sign-in modules.
import { watchSession, type SessionState } from '@/lib/auth/session';
import { supabase } from '@/lib/supabase';

export interface SessionContextValue {
  state: SessionState;
  /** Supabase Auth, so screens and tests share one client. */
  auth: AuthClient;
}

export const SessionContext = createContext<SessionContextValue | null>(null);

export interface SessionProviderProps {
  /** Defaults to the app's Supabase client. Tests pass a fake. */
  auth?: AuthClient;
  children: ReactNode;
}

/**
 * Tracks whether someone is signed in. Starts as `loading` until the stored
 * session is checked, so the sign-in screen doesn't flash at launch, then
 * follows every auth change. See `watchSession` for how it behaves offline.
 */
export function SessionProvider({ auth = supabase.auth, children }: Readonly<SessionProviderProps>) {
  const [state, setState] = useState<SessionState>({ status: 'loading' });

  useEffect(() => watchSession(auth, localStorage, setState), [auth]);

  const value = useMemo(() => ({ state, auth }), [state, auth]);
  return <SessionContext value={value}>{children}</SessionContext>;
}
