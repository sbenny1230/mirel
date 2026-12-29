import { router } from 'expo-router';
import { useState } from 'react';

import { Button } from '@/components/button';
import { FormError, FormProgress } from '@/components/form-message';
import { FormScreen } from '@/components/form-screen';
import { SecretField } from '@/components/secret-field';
import { ThemedText } from '@/components/themed-text';
import { useVault, useVaultState } from '@/hooks/use-vault';
import { WrongPassphraseError } from '@/lib/crypto';

/** Asked for on every cold launch: keys are never kept on the device. */
export default function UnlockScreen() {
  const vault = useVault();
  const state = useVaultState();
  const [passphrase, setPassphrase] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function submit() {
    if (busy || passphrase === '') return;
    setError(null);
    setBusy(true);
    try {
      await vault.unlock(passphrase);
    } catch (e) {
      setError(
        e instanceof WrongPassphraseError
          ? "That passphrase isn't right. Try again."
          : "Couldn't open your vault. Check your connection and try again.",
      );
    }
    setBusy(false);
  }

  return (
    <FormScreen title="Unlock Mirel">
      {state.status === 'locked' && state.foundExisting && (
        <ThemedText>
          You already set up a vault on another device. Enter the passphrase you chose there. The recovery code you just
          saw isn&apos;t used, so you can throw it away.
        </ThemedText>
      )}
      <SecretField
        label="Passphrase"
        value={passphrase}
        onChangeText={setPassphrase}
        autoComplete="current-password"
        onSubmitEditing={() => void submit()}
        disabled={busy}
      />
      <FormError message={error} />
      {busy && <FormProgress label="Unlocking…" />}
      <Button label="Unlock" onPress={() => void submit()} disabled={busy} busy={busy} />
      <Button
        label="Forgot passphrase?"
        variant="secondary"
        onPress={() => {
          router.push('/recover');
        }}
        disabled={busy}
      />
    </FormScreen>
  );
}
