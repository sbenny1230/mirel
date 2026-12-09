import Head from 'expo-router/head';
import { ObserveInteractiveMarker } from 'expo-observe';
import { StyleSheet } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { ThemedText } from '@/components/themed-text';
import { ThemedView } from '@/components/themed-view';
import { Spacing } from '@/constants/theme';

// Placeholder until the auth + vault + Today screens land.
export default function HomeScreen() {
  return (
    <ThemedView style={styles.container}>
      {/* Browser tab title on web (WCAG 2.4.2 Page Titled). */}
      <Head>
        <title>Mirel</title>
      </Head>
      <SafeAreaView style={styles.content}>
        <ThemedText type="title" accessibilityRole="header">
          Mirel
        </ThemedText>
        <ThemedText>Be intentional with the people you love.</ThemedText>
        {/* Time to interactive: this screen has nothing left to load. */}
        <ObserveInteractiveMarker />
      </SafeAreaView>
    </ThemedView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  content: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: Spacing.three, padding: Spacing.four },
});
