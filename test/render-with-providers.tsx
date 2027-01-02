import { render } from '@testing-library/react-native';
import { ThemeProvider } from 'expo-router';
import { type ReactElement, type ReactNode } from 'react';
import { SafeAreaProvider, type Metrics } from 'react-native-safe-area-context';

import { AppearanceProvider } from '@/components/appearance-provider';
import { useNavigationTheme } from '@/hooks/use-theme';

// A fixed phone-sized frame. The real provider measures the native window,
// which doesn't exist under Jest, so without metrics it renders nothing.
const testMetrics: Metrics = {
  frame: { x: 0, y: 0, width: 390, height: 844 },
  insets: { top: 47, left: 0, right: 0, bottom: 34 },
};

function NavigationTheme({ children }: Readonly<{ children: ReactNode }>) {
  return <ThemeProvider value={useNavigationTheme()}>{children}</ThemeProvider>;
}

function Providers({ children }: Readonly<{ children: ReactNode }>) {
  return (
    <SafeAreaProvider initialMetrics={testMetrics}>
      <AppearanceProvider>
        <NavigationTheme>{children}</NavigationTheme>
      </AppearanceProvider>
    </SafeAreaProvider>
  );
}

/**
 * Renders a screen or component inside the providers the app's root layout
 * gives it (safe area, appearance, navigation theme). Add new app-wide providers here so
 * every UI test picks them up.
 */
export function renderWithProviders(ui: ReactElement) {
  return render(ui, { wrapper: Providers });
}
