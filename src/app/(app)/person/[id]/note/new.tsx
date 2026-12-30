import { NoteForm } from '@/components/note-form';
import { AddRecordScreen } from '@/components/record-screens';

export default function AddNoteScreen() {
  return (
    <AddRecordScreen title="Add a note">
      {(person, repository, close) => (
        <NoteForm
          submitLabel="Save note"
          onSubmit={async (values) => {
            await repository.createNote({ personId: person.id, ...values });
            close();
          }}
          onCancel={close}
        />
      )}
    </AddRecordScreen>
  );
}
