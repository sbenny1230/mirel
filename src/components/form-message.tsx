import { useEffect } from 'react';
import { AccessibilityInfo, ActivityIndicator, StyleSheet, View } from 'react-native';

import { ThemedText } from '@/components/themed-text';
import { Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';

/** An error under a form. Announced to screen readers when it appears or changes. */
export function FormError({ message }: Readonly<{ message: string | null }>) {
  useEffect(() => {
    if (message) AccessibilityInfo.announceForAccessibility(message);
  }, [message]);
  if (!message) return null;
  return (
    <ThemedText accessibilityRole="alert" accessibilityLiveRegion="polite" themeColor="error">
      {message}
    </ThemedText>
  );
}

/** A spinner with a visible label, for work that takes a few seconds. */
export function FormProgress({ label }: Readonly<{ label: string }>) {
  const theme = useTheme();
  useEffect(() => {
    AccessibilityInfo.announceForAccessibility(label);
  }, [label]);
  return (
    <View style={styles.progress}>
      <ActivityIndicator accessibilityLabel={label} color={theme.accentText} />
      <ThemedText>{label}</ThemedText>
    </View>
  );
}

const styles = StyleSheet.create({
  progress: { flexDirection: 'row', alignItems: 'center', gap: Spacing.three },
});
