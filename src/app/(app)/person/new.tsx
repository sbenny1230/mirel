import { FormScreen } from '@/components/form-screen';
import { LoadingScreen } from '@/components/loading-screen';
import { PersonForm } from '@/components/person-form';
import { usePeopleRepository } from '@/hooks/use-people';
import { goBack } from '@/lib/navigation';

export default function AddPersonScreen() {
  const repository = usePeopleRepository();
  if (!repository) return <LoadingScreen />;
  return (
    <FormScreen title="Add a person">
      <PersonForm
        submitLabel="Save person"
        onSubmit={async (input) => {
          // Saved locally straight away; syncs in the background.
          await repository.createPerson(input);
          goBack();
        }}
        onCancel={() => {
          goBack();
        }}
      />
    </FormScreen>
  );
}
