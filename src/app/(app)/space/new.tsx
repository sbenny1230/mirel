import { AccessibilityInfo } from 'react-native';

import { FormActions } from '@/components/form-actions';
import { FormScreen } from '@/components/form-screen';
import { LoadingScreen } from '@/components/loading-screen';
import { TextField } from '@/components/text-field';
import { ThemedText } from '@/components/themed-text';
import { useModelForm } from '@/hooks/use-model-form';
import { useCreateSpace } from '@/hooks/use-spaces';
import { goBack } from '@/lib/navigation';

function NewSpaceForm({ createSpace }: Readonly<{ createSpace: (name: string) => Promise<void> }>) {
  const { formError, saving, field, save } = useModelForm({ name: '' }, async ({ name }) => {
    await createSpace(name);
    // The list behind this form has switched to it.
    AccessibilityInfo.announceForAccessibility(`${name.trim()} created and selected`);
    goBack();
  });
  return (
    <>
      <ThemedText>
        A separate list of people, for a family or a group of friends. Only you can see it: inviting others is coming
        later.
      </ThemedText>
      <TextField
        label="Name"
        required
        {...field('name')}
        autoFocus
        autoCapitalize="words"
        returnKeyType="done"
        onSubmitEditing={save}
      />
      <FormActions
        error={formError}
        submitLabel="Create space"
        saving={saving}
        onSave={save}
        onCancel={() => {
          goBack();
        }}
      />
    </>
  );
}

export default function NewSpaceScreen() {
  const createSpace = useCreateSpace();
  if (!createSpace) return <LoadingScreen />;
  return (
    <FormScreen title="New shared space">
      <NewSpaceForm createSpace={createSpace} />
    </FormScreen>
  );
}
