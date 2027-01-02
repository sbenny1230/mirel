import { useEffect } from 'react';
import { AccessibilityInfo, Pressable, StyleSheet } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { ThemedText } from '@/components/themed-text';
import { ThemedView } from '@/components/themed-view';
import { Radius, Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';

const TITLE = 'Something went wrong';
const MESSAGE = 'Your data is safe. Try again, and if this keeps happening, restart the app.';

export interface ErrorScreenProps {
  /** Clears the error and renders the screen again. */
  onRetry: () => void;
}

/**
 * Shown in place of a screen that crashed while rendering. It deliberately
 * doesn't show the error message, which can contain technical details that
 * mean nothing to the user.
 */
export function ErrorScreen({ onRetry }: Readonly<ErrorScreenProps>) {
  const theme = useTheme();

  // Screen readers don't notice a re-render, so say what happened.
  useEffect(() => {
    AccessibilityInfo.announceForAccessibility(`${TITLE}. ${MESSAGE}`);
  }, []);

  return (
    <ThemedView style={styles.container}>
      <SafeAreaView style={styles.content}>
        <ThemedText type="subtitle" accessibilityRole="header" accessibilityLiveRegion="assertive">
          {TITLE}
        </ThemedText>
        <ThemedText style={styles.message}>{MESSAGE}</ThemedText>
        <Pressable
          accessibilityRole="button"
          onPress={onRetry}
          style={({ pressed }) => [styles.button, { backgroundColor: pressed ? theme.surfaceSelected : theme.accent }]}
        >
          <ThemedText type="smallBold" style={{ color: theme.onAccent }}>
            Try again
          </ThemedText>
        </Pressable>
      </SafeAreaView>
    </ThemedView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  content: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: Spacing.three, padding: Spacing.four },
  message: { textAlign: 'center' },
  // 44pt minimum touch target (AGENTS.md). Padding, not a fixed height, so
  // the label can grow with the user's font size.
  button: {
    minHeight: 44,
    minWidth: 44,
    justifyContent: 'center',
    paddingHorizontal: Spacing.four,
    paddingVertical: Spacing.two,
    borderRadius: Radius.pill,
  },
});
