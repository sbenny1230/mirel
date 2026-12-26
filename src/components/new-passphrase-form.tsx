import { useState } from 'react';

import { Button } from '@/components/button';
import { FormError, FormProgress } from '@/components/form-message';
import { SecretField } from '@/components/secret-field';
import { MIN_PASSPHRASE_LENGTH } from '@/lib/crypto';

export interface NewPassphraseFormProps {
  submitLabel: string;
  /** Shown if `onSubmit` fails. */
  failureMessage: string;
  onSubmit: (passphrase: string) => Promise<void>;
}

/** Catches "aaaaaaaaaa" and "1212121212". The server could try guesses, so these matter. */
const MIN_DISTINCT_CHARACTERS = 5;

/** Enter and confirm a new passphrase. Used to create a vault and to recover one. */
export function NewPassphraseForm({ submitLabel, failureMessage, onSubmit }: Readonly<NewPassphraseFormProps>) {
  const [passphrase, setPassphrase] = useState('');
  const [confirmation, setConfirmation] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function submit() {
    if (busy) return;
    if (passphrase.trim().length < MIN_PASSPHRASE_LENGTH) {
      setError(`Use at least ${MIN_PASSPHRASE_LENGTH} characters.`);
      return;
    }
    if (new Set(passphrase).size < MIN_DISTINCT_CHARACTERS) {
      setError('That is too easy to guess. Try a few random words.');
      return;
    }
    if (passphrase !== confirmation) {
      setError("The two passphrases don't match.");
      return;
    }
    setError(null);
    setBusy(true);
    try {
      await onSubmit(passphrase);
    } catch {
      setError(failureMessage);
    }
    setBusy(false);
  }

  return (
    <>
      <SecretField
        label="Passphrase"
        value={passphrase}
        onChangeText={setPassphrase}
        autoComplete="new-password"
        disabled={busy}
      />
      <SecretField
        label="Confirm passphrase"
        value={confirmation}
        onChangeText={setConfirmation}
        autoComplete="new-password"
        onSubmitEditing={() => void submit()}
        disabled={busy}
      />
      <FormError message={error} />
      {busy && <FormProgress label="Securing your vault…" />}
      <Button label={submitLabel} onPress={() => void submit()} disabled={busy} busy={busy} />
    </>
  );
}
