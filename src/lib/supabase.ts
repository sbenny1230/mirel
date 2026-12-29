import 'expo-sqlite/localStorage/install';
import { createClient } from '@supabase/supabase-js';
import { AppState } from 'react-native';

const supabaseUrl = process.env.EXPO_PUBLIC_SUPABASE_URL;
const supabasePublishableKey = process.env.EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY;

if (!supabaseUrl || !supabasePublishableKey) {
  throw new Error(
    'Missing Supabase config: run via npm start (loads EAS env vars) and check they are set with eas env:list.',
  );
}

/**
 * On web, routes are also rendered on the server (web.output is "server"),
 * where there is no localStorage. Nobody is signed in there, so the server's
 * client keeps no session and never refreshes one.
 */
const canPersist = typeof window !== 'undefined' && typeof localStorage !== 'undefined';

/**
 * Supabase only ever sees ciphertext and routing metadata. The auth session
 * (a bearer token, not user content) is persisted via expo-sqlite's
 * localStorage polyfill, per the Expo Supabase guide.
 */
export const supabase = createClient(supabaseUrl, supabasePublishableKey, {
  auth: {
    ...(canPersist ? { storage: localStorage } : {}),
    autoRefreshToken: canPersist,
    persistSession: canPersist,
    // The web sign-in callback (src/app/auth/callback.tsx) exchanges the code
    // itself, so the client never reads tokens from a URL.
    detectSessionInUrl: false,
    // Web OAuth redirects return a one-time code, not tokens, and only the
    // browser that started sign-in holds the verifier that redeems it.
    flowType: 'pkce',
  },
});

AppState.addEventListener('change', (state) => {
  if (state === 'active') {
    void supabase.auth.startAutoRefresh();
  } else {
    void supabase.auth.stopAutoRefresh();
  }
});
