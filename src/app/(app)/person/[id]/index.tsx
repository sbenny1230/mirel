import { router } from 'expo-router';
import Head from 'expo-router/head';
import { useState } from 'react';
import { AccessibilityInfo, ScrollView, StyleSheet, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { Button } from '@/components/button';
import { DeleteAction } from '@/components/delete-action';
import { SyncStatus } from '@/components/sync-status';
import { GiftsSection } from '@/components/gifts-section';
import { ThemedText } from '@/components/themed-text';
import { ThemedView } from '@/components/themed-view';
import { WithPerson } from '@/components/with-person';
import { NotesSection } from '@/components/notes-section';
import { Column, Spacing } from '@/constants/theme';

function Detail({ label, value }: Readonly<{ label: string; value: string }>) {
  return (
    <View style={styles.detail}>
      <ThemedText type="smallBold" themeColor="textSecondary">
        {label}
      </ThemedText>
      <ThemedText>{value}</ThemedText>
    </View>
  );
}

export default function PersonScreen() {
  const [deleted, setDeleted] = useState(false);

  // Just deleted here: we're on the way back to the list, so don't flash "not found".
  if (deleted) return null;

  return (
    <WithPerson>
      {(person, repository) => (
        <ThemedView style={styles.fill}>
          {/* Not the person's name: tab titles can end up in browser history and sync. */}
          <Head>
            <title>Person · Mirel</title>
          </Head>
          <SafeAreaView style={styles.fill}>
            <SyncStatus />
            <ScrollView contentContainerStyle={styles.content}>
              <Button
                label="Back to people"
                variant="secondary"
                onPress={() => {
                  router.dismissTo('/');
                }}
              />
              <ThemedText type="subtitle" accessibilityRole="header">
                {person.name}
              </ThemedText>
              {person.nickname ? <Detail label="Nickname" value={person.nickname} /> : null}
              {person.relationship ? <Detail label="Relationship" value={person.relationship} /> : null}
              <NotesSection personId={person.id} />
              {/* Notes, dates and gift ideas go here in later stories. */}
              <GiftsSection personId={person.id} repository={repository} />
              <View style={styles.actions}>
                <Button
                  label="Edit"
                  onPress={() => {
                    router.push(`/person/${person.id}/edit`);
                  }}
                />
                <DeleteAction
                  question={`Delete ${person.name}?`}
                  warning="Their notes, dates and gift ideas will be deleted too. You can't undo this."
                  confirmLabel={`Delete ${person.name}`}
                  onDelete={async () => {
                    await repository.removePerson(person.id);
                    setDeleted(true);
                    AccessibilityInfo.announceForAccessibility(`${person.name} deleted`);
                    router.dismissTo('/');
                  }}
                />
              </View>
            </ScrollView>
          </SafeAreaView>
        </ThemedView>
      )}
    </WithPerson>
  );
}

const styles = StyleSheet.create({
  fill: { flex: 1 },
  content: { ...Column, gap: Spacing.four, padding: Spacing.four },
  detail: { gap: Spacing.one },
  actions: { gap: Spacing.three, marginTop: Spacing.three },
});
