import { Button } from '@/components/button';
import { FormError } from '@/components/form-message';

export interface FormActionsProps {
  /** Why the form couldn't be saved, if no one field is to blame. */
  error: string | null;
  submitLabel: string;
  saving: boolean;
  onSave: () => void;
  onCancel: () => void;
}

/** The end of a form: its error, Save and Cancel. */
export function FormActions({ error, submitLabel, saving, onSave, onCancel }: Readonly<FormActionsProps>) {
  return (
    <>
      <FormError message={error} />
      <Button label={submitLabel} onPress={onSave} disabled={saving} busy={saving} />
      <Button label="Cancel" variant="secondary" onPress={onCancel} disabled={saving} />
    </>
  );
}
