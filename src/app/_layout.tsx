import { DarkTheme, DefaultTheme, Stack, ThemeProvider } from 'expo-router';
import { Observe, ObserveErrorBoundary, ObserveRoot } from 'expo-observe';
import { useColorScheme } from 'react-native';

import { ErrorScreen } from '@/components/error-screen';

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

function RootLayout() {
  const colorScheme = useColorScheme();
  return (
    <ThemeProvider value={colorScheme === 'dark' ? DarkTheme : DefaultTheme}>
      {/* Records render errors, then shows a retry screen instead of a blank app. */}
      <ObserveErrorBoundary fallback={({ resetError }) => <ErrorScreen onRetry={resetError} />}>
        <Stack screenOptions={{ headerShown: false }} />
      </ObserveErrorBoundary>
    </ThemeProvider>
  );
}

export default ObserveRoot.wrap(RootLayout);
