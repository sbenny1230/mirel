import { FormScreen } from '@/components/form-screen';
import { NoteForm } from '@/components/note-form';
import { WithPerson } from '@/components/with-person';
import { goBack } from '@/lib/navigation';

export default function AddNoteScreen() {
  return (
    <WithPerson>
      {(person, repository) => (
        <FormScreen title="Add a note">
          <NoteForm
            submitLabel="Save note"
            onSubmit={async (values) => {
              await repository.createNote({ personId: person.id, ...values });
              goBack(`/person/${person.id}`);
            }}
            onCancel={() => {
              goBack(`/person/${person.id}`);
            }}
          />
        </FormScreen>
      )}
    </WithPerson>
  );
}
