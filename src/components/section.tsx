import type { ReactNode } from 'react';
import { StyleSheet, View } from 'react-native';

import { ThemedText } from '@/components/themed-text';
import { Spacing } from '@/constants/theme';

interface TitledProps {
  title: string;
  children: ReactNode;
}

/** A titled part of a screen, such as Notes on a person. */
export function Section({ title, children }: Readonly<TitledProps>) {
  return (
    <View style={styles.section}>
      <ThemedText style={styles.title} accessibilityRole="header">
        {title}
      </ThemedText>
      {children}
    </View>
  );
}

/** Rows under a small heading inside a `Section`. */
export function SectionGroup({ title, children }: Readonly<TitledProps>) {
  return (
    <View style={styles.group}>
      <ThemedText type="smallBold" themeColor="textSecondary" accessibilityRole="header">
        {title}
      </ThemedText>
      {children}
    </View>
  );
}

const styles = StyleSheet.create({
  section: { gap: Spacing.three },
  title: { fontSize: 22, lineHeight: 30, fontWeight: 600 },
  group: { gap: Spacing.two },
});
