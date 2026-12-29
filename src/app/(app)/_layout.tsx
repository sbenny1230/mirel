import { Stack } from 'expo-router';

import { SyncProvider } from '@/components/sync-provider';
import { useSession } from '@/hooks/use-session';
import { useVaultState } from '@/hooks/use-vault';

/**
 * Every screen in this folder needs an unlocked vault; the root layout guards
 * the whole folder. Leaving it (lock, sign-out) stops sync and wipes the keys.
 */
export default function AppLayout() {
  const { state: session } = useSession();
  const vault = useVaultState();
  // The guard is about to move away.
  if (session.status !== 'signed-in' || vault.status !== 'unlocked') return null;
  return (
    <SyncProvider userId={session.userId} vault={vault.vault}>
      <Stack screenOptions={{ headerShown: false }}>
        <Stack.Screen name="index" />
        <Stack.Screen name="person/[id]/index" />
        {/* Forms slide up over the screen they came from. */}
        <Stack.Screen name="person/new" options={{ presentation: 'modal' }} />
        <Stack.Screen name="person/[id]/edit" options={{ presentation: 'modal' }} />
      </Stack>
    </SyncProvider>
  );
}
