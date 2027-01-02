import { Stack } from 'expo-router';

import { SpaceProvider } from '@/components/space-provider';
import { SyncProvider, type SyncProviderProps } from '@/components/sync-provider';
import { openAppSyncSession, openLocalSyncSession } from '@/lib/sync/app-session';
import { useAccount } from '@/hooks/use-account';
import { useVaultState } from '@/hooks/use-vault';

/** Full height, so the fields and buttons fit above the keyboard. */
const formSheet = {
  presentation: 'formSheet' as const,
  sheetAllowedDetents: [1],
  sheetGrabberVisible: true,
};

/**
 * Every screen in this folder needs an unlocked vault; the root layout guards
 * the whole folder. Leaving it (lock, sign-out) stops sync and wipes the keys.
 */
export default function AppLayout() {
  const account = useAccount();
  const vault = useVaultState();
  // The guard is about to move away.
  if (account.status !== 'ready' || vault.status !== 'unlocked') return null;
  return (
    <DataProviders
      userId={account.userId}
      vault={vault.vault}
      // A guest's data stays on this device: no server, no sync.
      open={account.localOnly ? openLocalSyncSession : openAppSyncSession}
      localOnly={account.localOnly}
    >
      <Stack screenOptions={{ headerShown: false }}>
        <Stack.Screen name="index" />
        <Stack.Screen name="space/new" options={{ presentation: 'modal' }} />
        <Stack.Screen name="person/[id]/index" />
        <Stack.Screen name="person/[id]/gift/new" options={formSheet} />
        <Stack.Screen name="person/[id]/gift/[giftId]" options={formSheet} />
        {/* Forms slide up over the screen they came from. */}
        <Stack.Screen name="person/new" options={{ presentation: 'modal' }} />
        <Stack.Screen name="person/[id]/edit" options={{ presentation: 'modal' }} />
        <Stack.Screen name="person/[id]/note/new" options={formSheet} />
        <Stack.Screen name="person/[id]/note/[noteId]" options={formSheet} />
        <Stack.Screen name="settings/appearance" />
      </Stack>
    </DataProviders>
  );
}

/** The synced data, and which space of it the screens show. */
function DataProviders({ children, ...sync }: Readonly<SyncProviderProps>) {
  return (
    <SyncProvider {...sync}>
      <SpaceProvider>{children}</SpaceProvider>
    </SyncProvider>
  );
}
