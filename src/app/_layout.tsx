import { SplashScreen, Stack, ThemeProvider } from 'expo-router';
import { Observe, ObserveErrorBoundary, ObserveRoot } from 'expo-observe';
import { useEffect, type ReactNode } from 'react';
import { ActivityIndicator, StyleSheet } from 'react-native';

import { AppearanceProvider } from '@/components/appearance-provider';
import { Button } from '@/components/button';
import { ErrorScreen } from '@/components/error-screen';
import { FormScreen } from '@/components/form-screen';
import { SessionProvider } from '@/components/session-provider';
import { ThemedText } from '@/components/themed-text';
import { ThemedView } from '@/components/themed-view';
import { VaultProvider } from '@/components/vault-provider';
import { useAccount, type Account } from '@/hooks/use-account';
import { useNavigationTheme, useTheme } from '@/hooks/use-theme';
import { useVaultContext } from '@/hooks/use-vault';
import type { VaultState } from '@/lib/vault';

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

type Entry = 'sign-in' | 'create-vault' | 'unlock' | '(app)';

/** The one place someone belongs right now, or null while that's being worked out. */
function entryFor(account: Account, vault: VaultState): Entry | null {
  if (account.status === 'loading') return null;
  if (account.status === 'none') return 'sign-in';
  switch (vault.status) {
    case 'none':
      return 'create-vault';
    case 'locked':
      return 'unlock';
    case 'unlocked':
      return '(app)';
    case 'loading':
    case 'unavailable':
      return null;
  }
}

/**
 * Who can see what: signed out → sign-in, unless sign-in is off (see
 * SIGN_IN_REQUIRED), when they continue as a guest on this device; no vault →
 * create one; vault locked → unlock or recover; unlocked → the app. The web sign-in
 * callback is open to everyone. Screens that need the vault go in `(app)`.
 */
function RootNavigator() {
  const account = useAccount();
  const { state: vault, controller } = useVaultContext();
  const theme = useTheme();
  const entry = entryFor(account, vault);
  const unavailable = account.status === 'ready' && vault.status === 'unavailable';
  const settled = entry !== null || unavailable;

  useEffect(() => {
    if (settled) SplashScreen.hide();
  }, [settled]);

  if (unavailable) {
    return (
      <FormScreen title="Can't reach Mirel">
        <ThemedText>Connect to the internet to open your vault on this device for the first time.</ThemedText>
        <Button label="Try again" onPress={() => void controller?.start()} />
      </FormScreen>
    );
  }

  // Web has no native splash screen, so show a spinner for the moment it takes.
  if (!entry) {
    return (
      <ThemedView style={styles.loading}>
        <ActivityIndicator accessibilityLabel="Loading" color={theme.accentText} />
      </ThemedView>
    );
  }

  return (
    <Stack screenOptions={{ headerShown: false }}>
      <Stack.Protected guard={entry === '(app)'} redirectTo={entry}>
        <Stack.Screen name="(app)" />
      </Stack.Protected>
      <Stack.Protected guard={entry === 'sign-in'} redirectTo={entry}>
        <Stack.Screen name="sign-in" />
      </Stack.Protected>
      <Stack.Protected guard={entry === 'create-vault'} redirectTo={entry}>
        <Stack.Screen name="create-vault" />
      </Stack.Protected>
      <Stack.Protected guard={entry === 'unlock'} redirectTo={entry}>
        <Stack.Screen name="unlock" />
        <Stack.Screen name="recover" />
      </Stack.Protected>
      <Stack.Screen name="auth/callback" />
    </Stack>
  );
}

/** The navigation theme, in the palette and the light/dark mode the person chose. */
function NavigationTheme({ children }: Readonly<{ children: ReactNode }>) {
  return <ThemeProvider value={useNavigationTheme()}>{children}</ThemeProvider>;
}

function RootLayout() {
  return (
    <AppearanceProvider>
      <NavigationTheme>
        {/* Records render errors, then shows a retry screen instead of a blank app. */}
        <ObserveErrorBoundary fallback={({ resetError }) => <ErrorScreen onRetry={resetError} />}>
          <SessionProvider>
            <VaultProvider>
              <RootNavigator />
            </VaultProvider>
          </SessionProvider>
        </ObserveErrorBoundary>
      </NavigationTheme>
    </AppearanceProvider>
  );
}

const styles = StyleSheet.create({
  loading: { flex: 1, alignItems: 'center', justifyContent: 'center' },
});

export default ObserveRoot.wrap(RootLayout);
