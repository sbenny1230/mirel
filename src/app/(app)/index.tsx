import { router } from 'expo-router';
import Head from 'expo-router/head';
import { ObserveInteractiveMarker } from 'expo-observe';
import { FlatList, Pressable, StyleSheet, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { Button } from '@/components/button';
import { LoadingScreen } from '@/components/loading-screen';
import { SyncStatus } from '@/components/sync-status';
import { ThemedText } from '@/components/themed-text';
import { ThemedView } from '@/components/themed-view';
import { Column, Radius, Spacing } from '@/constants/theme';
import { usePeople } from '@/hooks/use-people';
import { useTheme } from '@/hooks/use-theme';
import { displayName, type Person } from '@/lib/model';

const openAddForm = () => {
  router.push('/person/new');
};

const openAppearance = () => {
  router.push('/settings/appearance');
};

function PersonRow({ person }: Readonly<{ person: Person }>) {
  const theme = useTheme();
  const name = displayName(person);
  return (
    <Pressable
      accessibilityRole="link"
      accessibilityLabel={person.relationship ? `${name}, ${person.relationship}` : name}
      onPress={() => {
        router.push(`/person/${person.id}`);
      }}
      style={({ pressed }) => [styles.row, { backgroundColor: pressed ? theme.surfaceSelected : theme.surface }]}
    >
      <ThemedText>{name}</ThemedText>
      {person.relationship ? (
        <ThemedText type="small" themeColor="textSecondary">
          {person.relationship}
        </ThemedText>
      ) : null}
    </Pressable>
  );
}

/** Space between the person cards. */
function Gap() {
  return <View style={styles.gap} />;
}

function EmptyState() {
  return (
    <View style={styles.empty}>
      <ThemedText type="subtitle" style={styles.centred}>
        Who matters to you?
      </ThemedText>
      <ThemedText themeColor="textSecondary" style={styles.centred}>
        Add the people you care about, and keep what you know about them in one private place.
      </ThemedText>
      <Button label="Add your first person" onPress={openAddForm} />
    </View>
  );
}

/** Home: everyone in "My people", A–Z. */
export default function PeopleScreen() {
  const theme = useTheme();
  const people = usePeople();

  return (
    <ThemedView style={styles.fill}>
      {/* Browser tab title on web (WCAG 2.4.2 Page Titled). */}
      <Head>
        <title>People · Mirel</title>
      </Head>
      <SafeAreaView style={styles.fill}>
        <View style={styles.header}>
          <ThemedText type="subtitle" accessibilityRole="header">
            People
          </ThemedText>
          <View style={styles.headerActions}>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Settings"
              accessibilityHint="Theme and appearance"
              onPress={openAppearance}
              style={({ pressed }) => [
                styles.settings,
                { backgroundColor: pressed ? theme.surfaceSelected : theme.accentSoft },
              ]}
            >
              <ThemedText type="smallBold">Settings</ThemedText>
            </Pressable>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Add person"
              onPress={openAddForm}
              style={({ pressed }) => [styles.add, { backgroundColor: theme.accent, opacity: pressed ? 0.85 : 1 }]}
            >
              <ThemedText type="subtitle" style={[styles.addLabel, { color: theme.onAccent }]} accessible={false}>
                +
              </ThemedText>
            </Pressable>
          </View>
        </View>
        <SyncStatus />
        {people === null ? (
          <LoadingScreen label="Loading people" />
        ) : (
          <FlatList
            data={people}
            keyExtractor={(person) => person.id}
            renderItem={({ item }) => <PersonRow person={item} />}
            ItemSeparatorComponent={Gap}
            ListEmptyComponent={EmptyState}
            contentContainerStyle={[styles.list, people.length === 0 && styles.grow]}
          />
        )}
        {/* Time to interactive: the list is on screen once local data has loaded. */}
        {people === null ? null : <ObserveInteractiveMarker />}
      </SafeAreaView>
    </ThemedView>
  );
}

const styles = StyleSheet.create({
  fill: { flex: 1 },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: Spacing.three,
    paddingHorizontal: Spacing.four,
    paddingVertical: Spacing.two,
  },
  headerActions: { flexDirection: 'row', alignItems: 'center', gap: Spacing.two },
  settings: {
    minHeight: 48,
    justifyContent: 'center',
    paddingHorizontal: Spacing.three,
    borderRadius: Radius.pill,
  },
  add: { minWidth: 48, minHeight: 48, borderRadius: 24, alignItems: 'center', justifyContent: 'center' },
  addLabel: { lineHeight: 36 },
  list: { paddingHorizontal: Spacing.four, paddingBottom: Spacing.five },
  grow: { flexGrow: 1 },
  row: {
    minHeight: 56,
    justifyContent: 'center',
    paddingVertical: Spacing.three,
    paddingHorizontal: Spacing.three,
    borderRadius: Radius.card,
    gap: Spacing.half,
  },
  gap: { height: Spacing.two },
  empty: { ...Column, flex: 1, justifyContent: 'center', gap: Spacing.four },
  centred: { textAlign: 'center' },
});
