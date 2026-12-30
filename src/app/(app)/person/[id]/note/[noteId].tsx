import { useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { AccessibilityInfo } from 'react-native';

import { DeleteAction } from '@/components/delete-action';
import { FormScreen } from '@/components/form-screen';
import { NoteForm } from '@/components/note-form';
import { RecordNotFound } from '@/components/record-not-found';
import { WithPerson } from '@/components/with-person';
import type { ModelRepository } from '@/lib/model';
import { goBack } from '@/lib/navigation';

function EditNote({ personId, repository }: Readonly<{ personId: string; repository: ModelRepository }>) {
  const { noteId } = useLocalSearchParams<{ noteId: string }>();
  // Read once: after a delete, the form stays put while the sheet closes.
  const [note] = useState(() => repository.getNote(noteId));
  if (note?.personId !== personId) {
    return <RecordNotFound title="Note not found" message="This note may have been deleted." personId={personId} />;
  }
  const close = () => {
    goBack(`/person/${personId}`);
  };
  return (
    <FormScreen title="Edit note">
      <NoteForm
        initial={note}
        submitLabel="Save changes"
        onSubmit={async (values) => {
          // An empty date is cleared.
          await repository.updateNote(note.id, values);
          close();
        }}
        onCancel={close}
      />
      <DeleteAction
        question="Delete this note?"
        warning="You can't undo this."
        confirmLabel="Delete note"
        onDelete={async () => {
          await repository.removeNote(note.id);
          AccessibilityInfo.announceForAccessibility('Note deleted');
          close();
        }}
      />
    </FormScreen>
  );
}

export default function EditNoteScreen() {
  return <WithPerson>{(person, repository) => <EditNote personId={person.id} repository={repository} />}</WithPerson>;
}
