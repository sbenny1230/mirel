import { useLocalSearchParams } from 'expo-router';

import { FormScreen } from '@/components/form-screen';
import { LoadingScreen } from '@/components/loading-screen';
import { PersonForm } from '@/components/person-form';
import { PersonNotFound } from '@/components/person-not-found';
import { usePeopleRepository, usePerson } from '@/hooks/use-people';
import { goBack } from '@/lib/navigation';

export default function EditPersonScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const repository = usePeopleRepository();
  const person = usePerson(id);
  if (!repository || person === undefined) return <LoadingScreen />;
  if (!person) return <PersonNotFound />;
  return (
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
  );
}
