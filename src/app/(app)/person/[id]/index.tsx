import { router, useLocalSearchParams } from 'expo-router';
import Head from 'expo-router/head';
import { useEffect, useState } from 'react';
import { AccessibilityInfo, ScrollView, StyleSheet, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { Button } from '@/components/button';
import { FormError } from '@/components/form-message';
import { LoadingScreen } from '@/components/loading-screen';
import { PersonNotFound } from '@/components/person-not-found';
import { SyncStatus } from '@/components/sync-status';
import { ThemedText } from '@/components/themed-text';
import { ThemedView } from '@/components/themed-view';
import { Spacing } from '@/constants/theme';
import { usePeopleRepository, usePerson } from '@/hooks/use-people';
import type { Person } from '@/lib/model';

const DELETE_FAILED = "Couldn't delete. Please try again.";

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

function ConfirmDelete({
  person,
  onDelete,
  onCancel,
}: Readonly<{ person: Person; onDelete: () => Promise<void>; onCancel: () => void }>) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const question = `Delete ${person.name}?`;
  const warning = "Their notes, dates and gift ideas will be deleted too. You can't undo this.";

  useEffect(() => {
    AccessibilityInfo.announceForAccessibility(`${question} ${warning}`);
  }, [question]);

  return (
    <ThemedView type="backgroundElement" style={styles.confirm}>
      <ThemedText type="smallBold" accessibilityRole="header">
        {question}
      </ThemedText>
      <ThemedText>{warning}</ThemedText>
      <FormError message={error} />
      <Button
        label={`Delete ${person.name}`}
        busy={busy}
        disabled={busy}
        onPress={() => {
          setBusy(true);
          setError(null);
          onDelete().catch(() => {
            setBusy(false);
            setError(DELETE_FAILED);
          });
        }}
      />
      <Button label="Keep" variant="secondary" disabled={busy} onPress={onCancel} />
    </ThemedView>
  );
}

export default function PersonScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const repository = usePeopleRepository();
  const person = usePerson(id);
  const [confirming, setConfirming] = useState(false);
  const [deleted, setDeleted] = useState(false);

  // Just deleted here: we're on the way back to the list, so don't flash "not found".
  if (deleted) return null;
  if (!repository || person === undefined) return <LoadingScreen />;
  if (!person) return <PersonNotFound />;

  return (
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
          {/* Notes, dates and gift ideas go here in later stories. */}
          <View style={styles.actions}>
            <Button
              label="Edit"
              onPress={() => {
                router.push(`/person/${person.id}/edit`);
              }}
            />
            {confirming ? (
              <ConfirmDelete
                person={person}
                onCancel={() => {
                  setConfirming(false);
                }}
                onDelete={async () => {
                  await repository.removePerson(person.id);
                  setDeleted(true);
                  AccessibilityInfo.announceForAccessibility(`${person.name} deleted`);
                  router.dismissTo('/');
                }}
              />
            ) : (
              <Button
                label="Delete"
                variant="secondary"
                onPress={() => {
                  setConfirming(true);
                }}
              />
            )}
          </View>
        </ScrollView>
      </SafeAreaView>
    </ThemedView>
  );
}

const styles = StyleSheet.create({
  fill: { flex: 1 },
  content: {
    gap: Spacing.four,
    padding: Spacing.four,
    width: '100%',
    maxWidth: 640,
    alignSelf: 'center',
  },
  detail: { gap: Spacing.one },
  actions: { gap: Spacing.three, marginTop: Spacing.three },
  confirm: { gap: Spacing.three, padding: Spacing.three, borderRadius: 12 },
});
