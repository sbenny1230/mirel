import { useLocalSearchParams } from 'expo-router';

import { NoteForm } from '@/components/note-form';
import { EditRecordScreen } from '@/components/record-screens';

export default function EditNoteScreen() {
  const { noteId } = useLocalSearchParams<{ noteId: string }>();
  return (
    <EditRecordScreen
      noun="note"
      load={(repository) => repository.getNote(noteId)}
      remove={(repository, id) => repository.removeNote(id)}
    >
      {(note, repository, close) => (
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
      )}
    </EditRecordScreen>
  );
}
