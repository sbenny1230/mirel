import { Redirect, router, useLocalSearchParams } from 'expo-router';
import Head from 'expo-router/head';
import { useEffect, useRef, useState } from 'react';
import { ActivityIndicator, StyleSheet } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { Button } from '@/components/button';
import { ThemedText } from '@/components/themed-text';
import { ThemedView } from '@/components/themed-view';
import { Spacing } from '@/constants/theme';
import { useSession } from '@/hooks/use-session';
import { useTheme } from '@/hooks/use-theme';

/**
 * Web only: Supabase sends the browser back here after Apple or Google sign-in,
 * with a one-time `code` (PKCE). Exchanging it needs the verifier this
 * browser stored when sign-in started, so a stolen link is useless.
 * The `code` param is filtered from telemetry in the root layout.
 */
export default function AuthCallbackScreen() {
  const { auth, state } = useSession();
  const theme = useTheme();
  const { code } = useLocalSearchParams<{ code?: string }>();
  const [failed, setFailed] = useState(typeof code !== 'string' || code === '');
  // A code works once; don't send it twice if the effect re-runs.
  const exchanged = useRef<string | null>(null);

  useEffect(() => {
    if (state.status === 'signed-in') return;
    if (typeof code !== 'string' || code === '' || exchanged.current === code) return;
    exchanged.current = code;
    auth.exchangeCodeForSession(code).then(
      ({ error }) => {
        if (error) setFailed(true);
      },
      () => {
        setFailed(true);
      },
    );
  }, [auth, code, state.status]);

  if (state.status === 'signed-in') return <Redirect href="/" />;

  return (
    <ThemedView style={styles.container}>
      <Head>
        <title>Signing in · Mirel</title>
      </Head>
      <SafeAreaView style={styles.content}>
        {failed ? (
          <>
            <ThemedText type="subtitle" accessibilityRole="header">
              Sign-in didn&apos;t finish
            </ThemedText>
            <ThemedText accessibilityLiveRegion="polite">
              The sign-in link has expired or was already used. Please try again.
            </ThemedText>
            <Button
              label="Back to sign in"
              onPress={() => {
                router.replace('/sign-in');
              }}
            />
          </>
        ) : (
          <>
            <ThemedText type="subtitle" accessibilityRole="header">
              Signing you in
            </ThemedText>
            <ActivityIndicator accessibilityLabel="Signing in" color={theme.accentText} />
          </>
        )}
      </SafeAreaView>
    </ThemedView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  content: {
    flex: 1,
    justifyContent: 'center',
    gap: Spacing.four,
    padding: Spacing.four,
    width: '100%',
    maxWidth: 480,
    alignSelf: 'center',
  },
});
