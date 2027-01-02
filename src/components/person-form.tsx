import { useRef } from 'react';
import { StyleSheet, View, type TextInputInstance } from 'react-native';

import { FormActions } from '@/components/form-actions';
import { TextField } from '@/components/text-field';
import { Spacing } from '@/constants/theme';
import { useModelForm } from '@/hooks/use-model-form';
import type { PersonInput } from '@/lib/model';

export interface PersonFormProps {
  initial?: PersonInput;
  submitLabel: string;
  /** Saves the input. Throw the model's `ValidationError` to show it next to its field. */
  onSubmit: (input: PersonInput) => Promise<void>;
  onCancel: () => void;
}

/** Name, nickname and relationship. Validation comes from the domain model. */
export function PersonForm({ initial, submitLabel, onSubmit, onCancel }: Readonly<PersonFormProps>) {
  const { values, errors, formError, saving, change, save } = useModelForm(
    {
      name: initial?.name ?? '',
      nickname: initial?.nickname ?? '',
      relationship: initial?.relationship ?? '',
    },
    onSubmit,
  );
  const nicknameRef = useRef<TextInputInstance>(null);
  const relationshipRef = useRef<TextInputInstance>(null);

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
        onSubmitEditing={save}
      />
      <FormActions error={formError} submitLabel={submitLabel} saving={saving} onSave={save} onCancel={onCancel} />
    </View>
  );
}

const styles = StyleSheet.create({
  form: { gap: Spacing.four },
});
