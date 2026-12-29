import { FormScreen } from '@/components/form-screen';
import { PersonForm } from '@/components/person-form';
import { WithPerson } from '@/components/with-person';
import { goBack } from '@/lib/navigation';

export default function EditPersonScreen() {
  return (
    <WithPerson>
      {(person, repository) => (
        <FormScreen title="Edit person">
          <PersonForm
            initial={person}
            submitLabel="Save changes"
            onSubmit={async ({ name, nickname, relationship }) => {
              // Every field is sent: an optional field left empty is cleared.
              await repository.updatePerson(person.id, {
                name,
                nickname: nickname ?? null,
                relationship: relationship ?? null,
              });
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
