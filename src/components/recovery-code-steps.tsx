import { setStringAsync } from 'expo-clipboard';
import { useState } from 'react';
import { AccessibilityInfo, StyleSheet, View } from 'react-native';

import { Button } from '@/components/button';
import { FormError, FormProgress } from '@/components/form-message';
import { SecretField } from '@/components/secret-field';
import { ThemedText } from '@/components/themed-text';
import { ThemedView } from '@/components/themed-view';
import { Spacing } from '@/constants/theme';
import { groupMatches, recoveryCodeGroups } from '@/lib/vault';
import { saveRecoveryCode } from '@/lib/vault/save-recovery-code';

const CLIPBOARD_LIFETIME_MS = 5 * 60 * 1000;

/** Shows the recovery code once, with ways to keep it. */
export function ShowRecoveryCode({
  recoveryCode,
  onContinue,
}: Readonly<{ recoveryCode: string; onContinue: () => void }>) {
  const [copied, setCopied] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function copy() {
    try {
      // Hidden from Android's clipboard preview, and on Apple devices not synced and gone in 5 minutes.
      await setStringAsync(recoveryCode, {
        android: { isSensitive: true },
        ios: { localOnly: true, expiresAt: new Date(Date.now() + CLIPBOARD_LIFETIME_MS) },
      });
      setCopied(true);
      AccessibilityInfo.announceForAccessibility('Recovery code copied');
    } catch {
      setError("Couldn't copy the code. Write it down instead.");
    }
  }

  async function save() {
    try {
      await saveRecoveryCode(recoveryCode);
    } catch {
      setError("Couldn't save the code. Copy it or write it down instead.");
    }
  }

  return (
    <>
      <ThemedText>
        This is the only other way into your vault if you forget your passphrase. Keep it somewhere safe, away from this
        device.
      </ThemedText>
      <View style={styles.code}>
        {recoveryCodeGroups(recoveryCode).map((group, index) => (
          <ThemedView key={`${index}-${group}`} type="backgroundElement" style={styles.group}>
            <ThemedText
              type="code"
              style={styles.groupText}
              // Spelled out, so screen readers don't read it as a word.
              accessibilityLabel={`Group ${index + 1}: ${group.split('').join(' ')}`}
            >
              {group}
            </ThemedText>
          </ThemedView>
        ))}
      </View>
      <Button label={copied ? 'Copied' : 'Copy code'} variant="secondary" onPress={() => void copy()} />
      <Button label="Save or share code" variant="secondary" onPress={() => void save()} />
      <FormError message={error} />
      <Button label="I've saved it" onPress={onContinue} />
    </>
  );
}

export interface ConfirmRecoveryCodeProps {
  recoveryCode: string;
  /** Which two groups to ask for (0-based). */
  positions: readonly [number, number];
  onConfirmed: () => Promise<void>;
  onBack: () => void;
}

/** Asks for two groups back, to be sure the code was really saved. Then finishes setup. */
export function ConfirmRecoveryCode({
  recoveryCode,
  positions,
  onConfirmed,
  onBack,
}: Readonly<ConfirmRecoveryCodeProps>) {
  const [typed, setTyped] = useState<[string, string]>(['', '']);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const groups = recoveryCodeGroups(recoveryCode);

  async function submit() {
    if (busy) return;
    if (!positions.every((position, i) => groupMatches(typed[i] ?? '', groups[position]))) {
      setError("That doesn't match your recovery code. Check it and try again.");
      return;
    }
    setError(null);
    setBusy(true);
    try {
      await onConfirmed();
    } catch {
      setError("Couldn't finish setting up. Check your connection and try again.");
    }
    setBusy(false);
  }

  return (
    <>
      <ThemedText>Type these two parts of your recovery code, to check you saved it.</ThemedText>
      <SecretField
        label={`Group ${positions[0] + 1}`}
        value={typed[0]}
        onChangeText={(value) => {
          setTyped([value, typed[1]]);
        }}
        hideable={false}
        autoComplete="off"
        disabled={busy}
      />
      <SecretField
        label={`Group ${positions[1] + 1}`}
        value={typed[1]}
        onChangeText={(value) => {
          setTyped([typed[0], value]);
        }}
        hideable={false}
        autoComplete="off"
        onSubmitEditing={() => void submit()}
        disabled={busy}
      />
      <FormError message={error} />
      {busy && <FormProgress label="Setting up your vault…" />}
      <Button label="Finish" onPress={() => void submit()} disabled={busy} busy={busy} />
      <Button label="Show the code again" variant="secondary" onPress={onBack} disabled={busy} />
    </>
  );
}

const styles = StyleSheet.create({
  code: { flexDirection: 'row', flexWrap: 'wrap', gap: Spacing.two },
  group: { borderRadius: 8, paddingHorizontal: Spacing.three, paddingVertical: Spacing.two },
  groupText: { fontSize: 18, lineHeight: 28 },
});
