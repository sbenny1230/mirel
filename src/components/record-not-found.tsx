import { router } from 'expo-router';

import { Button } from '@/components/button';
import { FormScreen } from '@/components/form-screen';
import { ThemedText } from '@/components/themed-text';

export interface RecordNotFoundProps {
  title: string;
  message: string;
  personId: string;
}

/** For a note or gift that doesn't exist, or was deleted (maybe on another device). */
export function RecordNotFound({ title, message, personId }: Readonly<RecordNotFoundProps>) {
  return (
    <FormScreen title={title}>
      <ThemedText>{message}</ThemedText>
      <Button
        label="Back to person"
        onPress={() => {
          router.dismissTo(`/person/${personId}`);
        }}
      />
    </FormScreen>
  );
}
