import { useRef } from 'react';
import { StyleSheet, View, type TextInputInstance } from 'react-native';

import { ChoiceField, type Choice } from '@/components/choice-field';
import { FormActions } from '@/components/form-actions';
import { TextField } from '@/components/text-field';
import { Spacing } from '@/constants/theme';
import { useOccasions } from '@/hooks/use-gifts';
import { useModelForm } from '@/hooks/use-model-form';
import { occasionName, type Gift, type GiftStatus } from '@/lib/model';

const STATUSES: readonly Choice<GiftStatus>[] = [
  { value: 'idea', label: 'Idea' },
  { value: 'bought', label: 'Bought' },
  { value: 'given', label: 'Given' },
];

/** What was typed. Empty optional fields mean "none". */
export type GiftFormValues = Record<'title' | 'url' | 'price' | 'occasionId', string> & { status: GiftStatus };

export interface GiftFormProps {
  personId: string;
  initial?: Gift;
  submitLabel: string;
  /** Saves the gift. Throw the model's `ValidationError` to show it next to its field. */
  onSubmit: (values: GiftFormValues) => Promise<void>;
  onCancel: () => void;
}

/** Title, link, price, status and occasion. Validation comes from the domain model. */
export function GiftForm({ personId, initial, submitLabel, onSubmit, onCancel }: Readonly<GiftFormProps>) {
  const occasions = useOccasions(personId);
  const { values, errors, formError, saving, change, field, save } = useModelForm<GiftFormValues>(
    {
      title: initial?.title ?? '',
      url: initial?.url ?? '',
      price: initial?.price ?? '',
      status: initial?.status ?? 'idea',
      // An occasion that has since been deleted counts as none.
      occasionId: occasions.find(({ id }) => id === initial?.occasionId)?.id ?? '',
    },
    onSubmit,
  );
  const urlRef = useRef<TextInputInstance>(null);
  const priceRef = useRef<TextInputInstance>(null);

  return (
    <View style={styles.form}>
      <TextField
        label="Gift"
        required
        {...field('title')}
        autoCapitalize="sentences"
        autoFocus={!initial}
        returnKeyType="next"
        submitBehavior="submit"
        onSubmitEditing={() => urlRef.current?.focus()}
      />
      <TextField
        ref={urlRef}
        label="Link"
        {...field('url')}
        autoCapitalize="none"
        keyboardType="url"
        returnKeyType="next"
        submitBehavior="submit"
        onSubmitEditing={() => priceRef.current?.focus()}
      />
      <TextField ref={priceRef} label="Price" {...field('price')} returnKeyType="done" onSubmitEditing={save} />
      <ChoiceField
        label="Status"
        choices={STATUSES}
        value={values.status}
        onChange={change('status')}
        error={errors.status}
        disabled={saving}
      />
      {occasions.length > 0 ? (
        <ChoiceField
          label="Occasion"
          choices={[
            { value: '', label: 'None' },
            ...occasions.map((occasion) => ({ value: occasion.id, label: occasionName(occasion) })),
          ]}
          value={values.occasionId}
          onChange={change('occasionId')}
          error={errors.occasionId}
          disabled={saving}
        />
      ) : null}
      <FormActions error={formError} submitLabel={submitLabel} saving={saving} onSave={save} onCancel={onCancel} />
    </View>
  );
}

const styles = StyleSheet.create({
  form: { gap: Spacing.four },
});
