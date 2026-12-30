import { useEffect, useState } from 'react';
import { AccessibilityInfo, StyleSheet } from 'react-native';

import { Button } from '@/components/button';
import { FormError } from '@/components/form-message';
import { ThemedText } from '@/components/themed-text';
import { ThemedView } from '@/components/themed-view';
import { Spacing } from '@/constants/theme';

const DELETE_FAILED = "Couldn't delete. Please try again.";

export interface DeleteActionProps {
  /** "Delete Ada?" */
  question: string;
  /** What will be lost. */
  warning: string;
  /** The button that really deletes. Say what goes, e.g. "Delete Ada". */
  confirmLabel: string;
  onDelete: () => Promise<void>;
}

function Confirm({
  question,
  warning,
  confirmLabel,
  onDelete,
  onCancel,
}: Readonly<DeleteActionProps & { onCancel: () => void }>) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    AccessibilityInfo.announceForAccessibility(`${question} ${warning}`);
  }, [question, warning]);

  return (
    <ThemedView type="backgroundElement" style={styles.confirm}>
      <ThemedText type="smallBold" accessibilityRole="header">
        {question}
      </ThemedText>
      <ThemedText>{warning}</ThemedText>
      <FormError message={error} />
      <Button
        label={confirmLabel}
        busy={busy}
        disabled={busy}
        onPress={() => {
          setBusy(true);
          setError(null);
          onDelete().catch(() => {
            setBusy(false);
            setError(DELETE_FAILED);
          });
        }}
      />
      <Button label="Keep" variant="secondary" disabled={busy} onPress={onCancel} />
    </ThemedView>
  );
}

/** A Delete button that asks first, in place. */
export function DeleteAction(props: Readonly<DeleteActionProps>) {
  const [confirming, setConfirming] = useState(false);
  if (confirming) {
    return (
      <Confirm
        {...props}
        onCancel={() => {
          setConfirming(false);
        }}
      />
    );
  }
  return (
    <Button
      label="Delete"
      variant="secondary"
      onPress={() => {
        setConfirming(true);
      }}
    />
  );
}

const styles = StyleSheet.create({
  confirm: { gap: Spacing.three, padding: Spacing.three, borderRadius: 12 },
});
