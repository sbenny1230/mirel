import { useState } from 'react';

import { FormScreen } from '@/components/form-screen';
import { NewPassphraseForm } from '@/components/new-passphrase-form';
import { ConfirmRecoveryCode, ShowRecoveryCode } from '@/components/recovery-code-steps';
import { ThemedText } from '@/components/themed-text';
import { useVault } from '@/hooks/use-vault';
import { getSodium } from '@/lib/crypto';
import { pickGroupsToConfirm, recoveryCodeGroups, type VaultDraft } from '@/lib/vault';

interface Draft {
  vault: VaultDraft;
  positions: [number, number];
}

/**
 * First-time setup: choose a passphrase, save the recovery code, prove it was
 * saved. Nothing is stored until the last step, so leaving early starts over.
 */
export default function CreateVaultScreen() {
  const vault = useVault();
  const [draft, setDraft] = useState<Draft | null>(null);
  const [confirming, setConfirming] = useState(false);

  if (!draft) {
    return (
      <FormScreen title="Create your passphrase">
        <ThemedText>
          Your passphrase encrypts everything you write, so only you can read it. A few random words work well.
        </ThemedText>
        <ThemedText>
          There is no reset. If you lose both your passphrase and your recovery code, your data is gone for good, and
          nobody can get it back, including us.
        </ThemedText>
        <NewPassphraseForm
          submitLabel="Continue"
          failureMessage="Couldn't create your vault. Please try again."
          onSubmit={async (passphrase) => {
            const created = await vault.create(passphrase);
            const groupCount = recoveryCodeGroups(created.recoveryCode).length;
            setDraft({ vault: created, positions: pickGroupsToConfirm(await getSodium(), groupCount) });
          }}
        />
      </FormScreen>
    );
  }

  const { recoveryCode } = draft.vault;
  return confirming ? (
    <FormScreen title="Check your recovery code">
      <ConfirmRecoveryCode
        recoveryCode={recoveryCode}
        positions={draft.positions}
        // The route guard moves on when the vault unlocks.
        onConfirmed={() => vault.finishCreate(draft.vault)}
        onBack={() => {
          setConfirming(false);
        }}
      />
    </FormScreen>
  ) : (
    <FormScreen title="Save your recovery code">
      <ShowRecoveryCode
        recoveryCode={recoveryCode}
        onContinue={() => {
          setConfirming(true);
        }}
      />
    </FormScreen>
  );
}
