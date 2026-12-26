import { DarkTheme, DefaultTheme, SplashScreen, Stack, ThemeProvider } from 'expo-router';
import { Observe, ObserveErrorBoundary, ObserveRoot } from 'expo-observe';
import { useEffect } from 'react';
import { ActivityIndicator, StyleSheet, useColorScheme } from 'react-native';

import { ErrorScreen } from '@/components/error-screen';
import { SessionProvider } from '@/components/session-provider';
import { ThemedView } from '@/components/themed-view';
import { useSession } from '@/hooks/use-session';
import { useTheme } from '@/hooks/use-theme';

// EAS Observe: startup and per-route performance, unhandled JS errors and
// native crashes from release builds. Must run before any screen mounts.
// Never send user content: Mirel is end-to-end encrypted, so nothing that
// leaves the device may include decrypted data (see docs/security-model.md).
Observe.configure({
  integrations: {
    'expo-router': {
      // Auth and invite deep links carry one-time secrets in the URL. Drop
      // them (and the URL) from navigation metrics.
      filteredParams: ['code', 'token', 'token_hash', 'access_token', 'refresh_token', 'invite'],
    },
  },
});

// Keep the native splash screen up until the stored session is restored, so
// the sign-in screen doesn't flash for someone who is already signed in.
void SplashScreen.preventAutoHideAsync();

/**
 * Who can see what. Signed-out people only reach /sign-in; signed-in people
 * never see it. The web sign-in callback is open to both. The vault states
 * (create, unlock) will add their own guards here.
 */
function RootNavigator() {
  const { state } = useSession();
  const theme = useTheme();
  const loading = state.status === 'loading';

  useEffect(() => {
    if (!loading) SplashScreen.hide();
  }, [loading]);

  // Web has no native splash screen, so show a spinner for the moment it takes.
  if (loading) {
    return (
      <ThemedView style={styles.loading}>
        <ActivityIndicator accessibilityLabel="Loading" color={theme.text} />
      </ThemedView>
    );
  }

  const signedIn = state.status === 'signed-in';
  return (
    <Stack screenOptions={{ headerShown: false }}>
      <Stack.Protected guard={signedIn} redirectTo="sign-in">
        <Stack.Screen name="index" />
      </Stack.Protected>
      <Stack.Protected guard={!signedIn}>
        <Stack.Screen name="sign-in" />
      </Stack.Protected>
      <Stack.Screen name="auth/callback" />
    </Stack>
  );
}

function RootLayout() {
  const colorScheme = useColorScheme();
  return (
    <ThemeProvider value={colorScheme === 'dark' ? DarkTheme : DefaultTheme}>
      {/* Records render errors, then shows a retry screen instead of a blank app. */}
      <ObserveErrorBoundary fallback={({ resetError }) => <ErrorScreen onRetry={resetError} />}>
        <SessionProvider>
          <RootNavigator />
        </SessionProvider>
      </ObserveErrorBoundary>
    </ThemeProvider>
  );
}

const styles = StyleSheet.create({
  loading: { flex: 1, alignItems: 'center', justifyContent: 'center' },
});

export default ObserveRoot.wrap(RootLayout);
