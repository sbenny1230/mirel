import { useEffect } from 'react';
import { AccessibilityInfo, StyleSheet, View } from 'react-native';

import { ThemedText } from '@/components/themed-text';
import { Spacing } from '@/constants/theme';
import { useSyncLocalOnly, useSyncStatus } from '@/hooks/use-sync';
import type { SyncStatus as Status } from '@/lib/sync';

export const SYNC_ERROR_MESSAGE = "Couldn't sync. We'll try again soon.";

/** A guest's data never syncs, so there is no queue or error to report. */
export const LOCAL_ONLY_MESSAGE = 'Saved on this device only';

const changesWaiting = (n: number) => `${n} ${n === 1 ? 'change' : 'changes'} waiting`;

/** The message to show, or null when everything is up to date. */
export function syncStatusMessage(status: Status): string | null {
  if (!status.online) return status.pendingCount > 0 ? `Offline · ${changesWaiting(status.pendingCount)}` : 'Offline';
  if (status.syncing) return 'Syncing…';
  // Deliberately generic: error details are technical and may name internals.
  if (status.lastError) return SYNC_ERROR_MESSAGE;
  return null;
}

/**
 * A quiet one-line sync indicator: "Offline · 3 changes waiting", "Syncing…",
 * or a short message after an error. Renders nothing when up to date.
 * Must be inside <SyncProvider>.
 */
export function SyncStatus() {
  const status = useSyncStatus();
  const localOnly = useSyncLocalOnly();
  const message = localOnly ? LOCAL_ONLY_MESSAGE : syncStatusMessage(status);
  const isError = message === SYNC_ERROR_MESSAGE;

  // Screen readers don't notice a quiet text change on iOS; say errors out loud.
  useEffect(() => {
    if (isError) AccessibilityInfo.announceForAccessibility(SYNC_ERROR_MESSAGE);
  }, [isError]);

  if (!message) return null;
  return (
    // One element for screen readers. role="status" is an ARIA live region on
    // web; accessibilityLiveRegion does the same on Android.
    <View
      style={styles.container}
      accessible
      accessibilityLabel={message}
      role="status"
      accessibilityLiveRegion="polite"
      accessibilityState={{ busy: status.syncing }}
    >
      <ThemedText type="small" themeColor="textSecondary">
        {message}
      </ThemedText>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { paddingVertical: Spacing.one, paddingHorizontal: Spacing.two, alignItems: 'center' },
});
