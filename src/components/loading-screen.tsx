import { ActivityIndicator, StyleSheet } from 'react-native';

import { ThemedView } from '@/components/themed-view';
import { useTheme } from '@/hooks/use-theme';

/** Shown for the moment it takes to open the on-device data. */
export function LoadingScreen({ label = 'Loading' }: Readonly<{ label?: string }>) {
  const theme = useTheme();
  return (
    <ThemedView style={styles.fill}>
      <ActivityIndicator accessibilityLabel={label} color={theme.accentText} />
    </ThemedView>
  );
}

const styles = StyleSheet.create({
  fill: { flex: 1, alignItems: 'center', justifyContent: 'center' },
});
