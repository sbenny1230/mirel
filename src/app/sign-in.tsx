import Head from 'expo-router/head';
import { ObserveInteractiveMarker } from 'expo-observe';
import { useEffect, useMemo, useState } from 'react';
import { AccessibilityInfo, ActivityIndicator, Platform, ScrollView, StyleSheet, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { AppleSignInButton } from '@/components/apple-sign-in-button';
import { SignInButton } from '@/components/sign-in-button';
import { ThemedText } from '@/components/themed-text';
import { ThemedView } from '@/components/themed-view';
import { Spacing } from '@/constants/theme';
import { useSession } from '@/hooks/use-session';
import { useTheme } from '@/hooks/use-theme';
import {
  availableProviders,
  isAppleSignInAvailable,
  missingConfigWarnings,
  readAuthConfig,
  signInWith,
  type AuthProvider,
} from '@/lib/auth';

const SIGN_IN_FAILED = "Sign-in didn't work. Check your connection and try again.";

export default function SignInScreen() {
  const { auth } = useSession();
  const theme = useTheme();
  const config = useMemo(() => readAuthConfig(), []);
  const [appleAvailable, setAppleAvailable] = useState(false);
  const [busy, setBusy] = useState<AuthProvider | null>(null);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    let active = true;
    isAppleSignInAvailable().then(
      (available) => {
        if (active) setAppleAvailable(available);
      },
      () => undefined,
    );
    if (__DEV__) {
      for (const warning of missingConfigWarnings(Platform.OS, config)) console.warn(warning);
    }
    return () => {
      active = false;
    };
  }, [config]);

  const providers = availableProviders(Platform.OS, config, appleAvailable);

  async function start(provider: AuthProvider) {
    if (busy) return;
    setBusy(provider);
    setFailed(false);
    try {
      // On success the session provider sees the new session and the route guard moves on.
      const outcome = await signInWith(provider, auth, config);
      if (outcome !== 'redirecting') setBusy(null);
    } catch {
      setBusy(null);
      setFailed(true);
      AccessibilityInfo.announceForAccessibility(SIGN_IN_FAILED);
    }
  }

  return (
    <ThemedView style={styles.container}>
      <Head>
        <title>Sign in · Mirel</title>
      </Head>
      <SafeAreaView style={styles.safeArea}>
        <ScrollView contentContainerStyle={styles.content}>
          <View style={styles.intro}>
            <ThemedText type="subtitle" accessibilityRole="header">
              Sign in to Mirel
            </ThemedText>
            <ThemedText themeColor="textSecondary">
              Everything you write is end-to-end encrypted. Signing in only tells Mirel who you are. It can&apos;t read
              your notes.
            </ThemedText>
          </View>

          <View style={styles.buttons}>
            {providers.includes('apple') && (
              <AppleSignInButton onPress={() => void start('apple')} disabled={busy !== null} busy={busy === 'apple'} />
            )}
            {providers.includes('google') && (
              <SignInButton
                label="Continue with Google"
                onPress={() => void start('google')}
                disabled={busy !== null}
                busy={busy === 'google'}
              />
            )}
            {providers.length === 0 && (
              <ThemedText themeColor="textSecondary">Sign-in isn&apos;t set up in this build yet.</ThemedText>
            )}
            {busy && <ActivityIndicator accessibilityLabel="Signing in" color={theme.text} />}
          </View>

          {failed && (
            <ThemedText accessibilityRole="alert" accessibilityLiveRegion="polite" themeColor="error">
              {SIGN_IN_FAILED}
            </ThemedText>
          )}
        </ScrollView>
        <ObserveInteractiveMarker />
      </SafeAreaView>
    </ThemedView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  safeArea: { flex: 1 },
  content: {
    flexGrow: 1,
    justifyContent: 'center',
    gap: Spacing.five,
    padding: Spacing.four,
    width: '100%',
    maxWidth: 480,
    alignSelf: 'center',
  },
  intro: { gap: Spacing.three },
  buttons: { gap: Spacing.three },
});
