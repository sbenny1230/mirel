import { useRef, useState } from 'react';

import { ValidationError } from '@/lib/model';

const SAVE_FAILED = "Couldn't save. Please try again.";

/**
 * State for a form that saves one record. The domain model's `ValidationError`
 * shows next to the field it names; any other failure shows under the form.
 */
export function useModelForm<Values extends Record<string, string>>(
  initial: Values,
  onSubmit: (values: Values) => Promise<void>,
) {
  const [values, setValues] = useState(initial);
  const [errors, setErrors] = useState<Partial<Record<keyof Values, string>>>({});
  const [formError, setFormError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  // A ref, not state: two quick taps can both land before the disabled button re-renders.
  const savingRef = useRef(false);

  const change =
    <Field extends keyof Values>(field: Field) =>
    (value: Values[Field]) => {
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
      if (error instanceof ValidationError && error.field in values) {
        setErrors({ [error.field]: error.message } as Partial<Record<keyof Values, string>>);
      } else {
        setFormError(SAVE_FAILED);
      }
    } finally {
      savingRef.current = false;
      setSaving(false);
    }
  };

  /** The props that tie a `TextField` to one value. */
  const field = <Field extends keyof Values>(name: Field) => ({
    value: values[name],
    onChangeText: change(name) as (value: string) => void,
    error: errors[name],
    disabled: saving,
  });

  return { values, errors, formError, saving, change, field, save: () => void save() };
}
