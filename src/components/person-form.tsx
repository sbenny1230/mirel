import { useRef, useState } from 'react';
import { StyleSheet, View, type TextInputInstance } from 'react-native';

import { Button } from '@/components/button';
import { FormError } from '@/components/form-message';
import { TextField } from '@/components/text-field';
import { Spacing } from '@/constants/theme';
import { ValidationError, type PersonInput } from '@/lib/model';

type Field = 'name' | 'nickname' | 'relationship';
const FIELDS: readonly string[] = ['name', 'nickname', 'relationship'] satisfies Field[];

const SAVE_FAILED = "Couldn't save. Please try again.";

export interface PersonFormProps {
  initial?: PersonInput;
  submitLabel: string;
  /** Saves the input. Throw the model's `ValidationError` to show it next to its field. */
  onSubmit: (input: PersonInput) => Promise<void>;
  onCancel: () => void;
}

/** Name, nickname and relationship. Validation comes from the domain model. */
export function PersonForm({ initial, submitLabel, onSubmit, onCancel }: Readonly<PersonFormProps>) {
  const [values, setValues] = useState<Record<Field, string>>({
    name: initial?.name ?? '',
    nickname: initial?.nickname ?? '',
    relationship: initial?.relationship ?? '',
  });
  const [errors, setErrors] = useState<Partial<Record<Field, string>>>({});
  const [formError, setFormError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const nicknameRef = useRef<TextInputInstance>(null);
  const relationshipRef = useRef<TextInputInstance>(null);
  // A ref, not state: two quick taps can both land before the disabled button re-renders.
  const savingRef = useRef(false);

  const change = (field: Field) => (value: string) => {
    setValues((current) => ({ ...current, [field]: value }));
    // The message described the old value; drop it once they start fixing it.
    setErrors((current) => ({ ...current, [field]: undefined }));
  };

  const save = async () => {
    if (savingRef.current) return;
    savingRef.current = true;
    setSaving(true);
    setErrors({});
    setFormError(null);
    try {
      await onSubmit(values);
    } catch (error) {
      if (error instanceof ValidationError && FIELDS.includes(error.field)) {
        setErrors({ [error.field]: error.message });
      } else {
        setFormError(SAVE_FAILED);
      }
    } finally {
      savingRef.current = false;
      setSaving(false);
    }
  };

  return (
    <View style={styles.form}>
      <TextField
        label="Name"
        required
        value={values.name}
        onChangeText={change('name')}
        error={errors.name}
        disabled={saving}
        autoCapitalize="words"
        autoFocus={!initial}
        returnKeyType="next"
        submitBehavior="submit"
        onSubmitEditing={() => nicknameRef.current?.focus()}
      />
      <TextField
        ref={nicknameRef}
        label="Nickname"
        value={values.nickname}
        onChangeText={change('nickname')}
        error={errors.nickname}
        disabled={saving}
        autoCapitalize="words"
        returnKeyType="next"
        submitBehavior="submit"
        onSubmitEditing={() => relationshipRef.current?.focus()}
      />
      <TextField
        ref={relationshipRef}
        label="Relationship"
        value={values.relationship}
        onChangeText={change('relationship')}
        error={errors.relationship}
        disabled={saving}
        returnKeyType="done"
        onSubmitEditing={() => void save()}
      />
      <FormError message={formError} />
      <Button label={submitLabel} onPress={() => void save()} disabled={saving} busy={saving} />
      <Button label="Cancel" variant="secondary" onPress={onCancel} disabled={saving} />
    </View>
  );
}

const styles = StyleSheet.create({
  form: { gap: Spacing.four },
});
