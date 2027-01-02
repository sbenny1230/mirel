import { router } from 'expo-router';
import { openBrowserAsync } from 'expo-web-browser';
import { useState } from 'react';
import { AccessibilityInfo, Pressable, StyleSheet, View } from 'react-native';

import { Button } from '@/components/button';
import { FormError } from '@/components/form-message';
import { ThemedText } from '@/components/themed-text';
import { ThemedView } from '@/components/themed-view';
import { Spacing } from '@/constants/theme';
import { isWebLink, occasionName, type Gift, type GiftStatus, type Occasion } from '@/lib/model';

/** The one-tap change for each status. A given gift can still be changed in the form. */
const NEXT: Partial<Record<GiftStatus, { status: GiftStatus; label: string; done: string }>> = {
  idea: { status: 'bought', label: 'Mark bought', done: 'marked bought' },
  bought: { status: 'given', label: 'Mark given', done: 'marked given' },
};

export interface GiftRowProps {
  gift: Gift;
  /** The occasion it's for, if that still exists. */
  occasion: Occasion | undefined;
  onStatusChange: (status: GiftStatus) => Promise<void>;
}

export function GiftRow({ gift, occasion, onStatusChange }: Readonly<GiftRowProps>) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const next = NEXT[gift.status];
  const { url } = gift;
  const details = [gift.price, occasion && `For ${occasionName(occasion)}`].filter(Boolean).join(' · ');

  const advance = async ({ status, done }: NonNullable<typeof next>) => {
    setBusy(true);
    setError(null);
    try {
      await onStatusChange(status);
      // The row moves to another group, so say what happened.
      AccessibilityInfo.announceForAccessibility(`${gift.title} ${done}`);
    } catch {
      setError("Couldn't save. Please try again.");
    } finally {
      setBusy(false);
    }
  };

  const open = async (link: string) => {
    setError(null);
    try {
      await openBrowserAsync(link);
    } catch {
      setError("Couldn't open the link.");
    }
  };

  return (
    <ThemedView type="backgroundElement" style={styles.row}>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={details ? `${gift.title}, ${details}` : gift.title}
        accessibilityHint="Edit or delete this gift"
        onPress={() => {
          router.push(`/person/${gift.personId}/gift/${gift.id}`);
        }}
        style={styles.summary}
      >
        <ThemedText>{gift.title}</ThemedText>
        {details ? (
          <ThemedText type="small" themeColor="textSecondary">
            {details}
          </ThemedText>
        ) : null}
      </Pressable>
      <FormError message={error} />
      {next || url ? (
        <View style={styles.actions}>
          {next ? (
            <Button
              label={next.label}
              accessibilityLabel={`${next.label}: ${gift.title}`}
              variant="secondary"
              busy={busy}
              disabled={busy}
              onPress={() => void advance(next)}
            />
          ) : null}
          {/* Checked again here, not only when saving: nothing else may reach the browser. */}
          {url && isWebLink(url) ? (
            <Button
              label="Open link"
              accessibilityLabel={`Open link: ${gift.title}`}
              variant="secondary"
              onPress={() => void open(url)}
            />
          ) : null}
        </View>
      ) : null}
    </ThemedView>
  );
}

const styles = StyleSheet.create({
  row: { borderRadius: 12, paddingHorizontal: Spacing.three, paddingVertical: Spacing.two, gap: Spacing.two },
  summary: { minHeight: 48, justifyContent: 'center', gap: Spacing.half },
  actions: { flexDirection: 'row', flexWrap: 'wrap', gap: Spacing.two },
});
