import { router } from 'expo-router';
import { Pressable, StyleSheet } from 'react-native';

import { Button } from '@/components/button';
import { Section, SectionGroup } from '@/components/section';
import { ThemedText } from '@/components/themed-text';
import { Spacing } from '@/constants/theme';
import { useNotes } from '@/hooks/use-notes';
import { useTheme } from '@/hooks/use-theme';
import { displayCalendarDate } from '@/lib/dates';
import { groupNotes, type Note, type NoteCategory } from '@/lib/model';

const HEADINGS: Record<NoteCategory, string> = {
  like: 'Likes',
  dislike: 'Dislikes',
  moment: 'Moments',
  other: 'Other',
};

function NoteRow({ note }: Readonly<{ note: Note }>) {
  const theme = useTheme();
  const date = note.date ? displayCalendarDate(note.date) : null;
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={date ? `${note.text}, ${date}` : note.text}
      accessibilityHint="Edit or delete this note"
      onPress={() => {
        router.push(`/person/${note.personId}/note/${note.id}`);
      }}
      style={({ pressed }) => [
        styles.row,
        { backgroundColor: pressed ? theme.backgroundSelected : theme.backgroundElement },
      ]}
    >
      <ThemedText>{note.text}</ThemedText>
      {date ? (
        <ThemedText type="small" themeColor="textSecondary">
          {date}
        </ThemedText>
      ) : null}
    </Pressable>
  );
}

/** What you know about someone, grouped by category. */
export function NotesSection({ personId }: Readonly<{ personId: string }>) {
  const groups = groupNotes(useNotes(personId));
  return (
    <Section title="Notes">
      {groups.length === 0 ? <ThemedText themeColor="textSecondary">What do they love?</ThemedText> : null}
      {groups.map(({ category, notes }) => (
        <SectionGroup key={category} title={HEADINGS[category]}>
          {notes.map((note) => (
            <NoteRow key={note.id} note={note} />
          ))}
        </SectionGroup>
      ))}
      <Button
        label="Add note"
        variant="secondary"
        onPress={() => {
          router.push(`/person/${personId}/note/new`);
        }}
      />
    </Section>
  );
}

const styles = StyleSheet.create({
  row: {
    minHeight: 48,
    justifyContent: 'center',
    gap: Spacing.half,
    borderRadius: 12,
    paddingHorizontal: Spacing.three,
    paddingVertical: Spacing.two,
  },
});
