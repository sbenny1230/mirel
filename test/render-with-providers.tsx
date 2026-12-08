import { render, type RenderOptions } from '@testing-library/react-native';
import { DefaultTheme, ThemeProvider } from 'expo-router';
import { type ReactElement, type ReactNode } from 'react';
import { SafeAreaProvider, type Metrics } from 'react-native-safe-area-context';

// A fixed phone-sized frame. The real provider measures the native window,
// which doesn't exist under Jest, so without metrics it renders nothing.
const testMetrics: Metrics = {
  frame: { x: 0, y: 0, width: 390, height: 844 },
  insets: { top: 47, left: 0, right: 0, bottom: 34 },
};

function Providers({ children }: Readonly<{ children: ReactNode }>) {
  return (
    <SafeAreaProvider initialMetrics={testMetrics}>
      <ThemeProvider value={DefaultTheme}>{children}</ThemeProvider>
    </SafeAreaProvider>
  );
}

/**
 * Renders a screen or component inside the providers the app's root layout
 * gives it (safe area, navigation theme). Add new app-wide providers here so
 * every UI test picks them up.
 */
export function renderWithProviders(ui: ReactElement, options?: Omit<RenderOptions, 'wrapper'>) {
  return render(ui, { ...options, wrapper: Providers });
}
