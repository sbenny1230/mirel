import { StyleSheet, View } from 'react-native';

import { ChoiceField, type Choice } from '@/components/choice-field';
import { FormActions } from '@/components/form-actions';
import { TextField } from '@/components/text-field';
import { Spacing } from '@/constants/theme';
import { useModelForm } from '@/hooks/use-model-form';
import type { Note, NoteCategory } from '@/lib/model';

const CATEGORIES: readonly Choice<NoteCategory>[] = [
  { value: 'like', label: 'Like' },
  { value: 'dislike', label: 'Dislike' },
  { value: 'moment', label: 'Moment' },
  { value: 'other', label: 'Other' },
];

/** What was typed. An empty `date` means no date. */
export type NoteFormValues = Record<'text' | 'date', string> & { category: NoteCategory };

export interface NoteFormProps {
  initial?: Note;
  submitLabel: string;
  /** Saves the note. Throw the model's `ValidationError` to show it next to its field. */
  onSubmit: (values: NoteFormValues) => Promise<void>;
  onCancel: () => void;
}

/** Category, text and an optional date. Validation comes from the domain model. */
export function NoteForm({ initial, submitLabel, onSubmit, onCancel }: Readonly<NoteFormProps>) {
  const { values, errors, formError, saving, change, save } = useModelForm<NoteFormValues>(
    { category: initial?.category ?? 'like', text: initial?.text ?? '', date: initial?.date ?? '' },
    onSubmit,
  );
  return (
    <View style={styles.form}>
      <ChoiceField
        label="Category"
        choices={CATEGORIES}
        value={values.category}
        onChange={change('category')}
        error={errors.category}
        disabled={saving}
      />
      <TextField
        label="Note"
        required
        multiline
        value={values.text}
        onChangeText={change('text')}
        error={errors.text}
        disabled={saving}
        autoCapitalize="sentences"
        autoFocus={!initial}
      />
      <TextField
        label="Date"
        help="Year, month, day, like 2026-12-30"
        value={values.date}
        onChangeText={change('date')}
        error={errors.date}
        disabled={saving}
        keyboardType="numbers-and-punctuation"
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
