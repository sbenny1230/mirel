import { router } from 'expo-router';
import { useState } from 'react';

import { Button } from '@/components/button';
import { FormError } from '@/components/form-message';
import { FormScreen } from '@/components/form-screen';
import { NewPassphraseForm } from '@/components/new-passphrase-form';
import { SecretField } from '@/components/secret-field';
import { ThemedText } from '@/components/themed-text';
import { useVault } from '@/hooks/use-vault';
import { PassphraseSavedError } from '@/lib/vault';

/** Forgotten passphrase: prove you have the recovery code, then choose a new passphrase. */
export default function RecoverScreen() {
  const vault = useVault();
  const [recoveryCode, setRecoveryCode] = useState('');
  const [accepted, setAccepted] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function check() {
    setError(null);
    try {
      if (await vault.checkRecoveryCode(recoveryCode)) setAccepted(true);
      else setError("That recovery code isn't right. Check it and try again.");
    } catch {
      setError("Couldn't check the code. Please try again.");
    }
  }

  if (accepted) {
    return (
      <FormScreen title="Choose a new passphrase">
        <ThemedText>Your recovery code stays the same, so keep it safe.</ThemedText>
        <NewPassphraseForm
          submitLabel="Save and unlock"
          failureMessage="Couldn't save your new passphrase. Check your connection and try again."
          onSubmit={async (passphrase) => {
            try {
              await vault.recover(recoveryCode, passphrase);
            } catch (e) {
              if (!(e instanceof PassphraseSavedError)) throw e;
              router.replace('/unlock');
            }
          }}
        />
      </FormScreen>
    );
  }

  return (
    <FormScreen title="Use your recovery code">
      <ThemedText>Enter the code you saved when you set up Mirel. Dashes and capitals don&apos;t matter.</ThemedText>
      <SecretField
        label="Recovery code"
        value={recoveryCode}
        onChangeText={setRecoveryCode}
        hideable={false}
        autoComplete="off"
        onSubmitEditing={() => void check()}
      />
      <FormError message={error} />
      <Button label="Continue" onPress={() => void check()} />
      <Button
        label="Back"
        variant="secondary"
        onPress={() => {
          router.replace('/unlock');
        }}
      />
    </FormScreen>
  );
}
