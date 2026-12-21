import { act, screen, userEvent } from '@testing-library/react-native';
import { Pressable, Text, View } from 'react-native';

import { SyncProvider } from '@/components/sync-provider';
import { SyncStatus } from '@/components/sync-status';
import { useEntities, useSyncEngine, useSyncStatus } from '@/hooks/use-sync';
import type { Sodium, UnlockedVault } from '@/lib/crypto';
import type { SyncSession } from '@/lib/sync';
import { openAppSyncSession } from '@/lib/sync/app-session';
import {
  FakeServer,
  generateSpaceKey,
  getSodium,
  TEST_SPACE,
  testDevice,
  testVault,
  type TestDevice,
} from '@/lib/sync/testing/session-fixtures';

import { renderWithProviders } from '../../../test/render-with-providers';

// The real opener needs Supabase and native SQLite; every test injects its own.
jest.mock('@/lib/sync/app-session', () => ({ openAppSyncSession: jest.fn() }));

const USER = '00000000-0000-4000-8000-000000000001';

function People({ kind = 'person' }: Readonly<{ kind?: string }>) {
  const people = useEntities(kind);
  const engine = useSyncEngine();
  return (
    <View>
      {people.map((p) => (
        <Text key={p.id}>{typeof p.fields.name === 'string' ? p.fields.name : ''}</Text>
      ))}
      <Pressable
        accessibilityRole="button"
        onPress={() => void engine?.create(TEST_SPACE, 'person', { name: 'Grace' })}
      >
        <Text>Add Grace</Text>
      </Pressable>
    </View>
  );
}

let sodium: Sodium;
let vault: UnlockedVault;
let server: FakeServer;
let spaceKey: Uint8Array;

beforeAll(async () => {
  sodium = await getSodium();
});

beforeEach(() => {
  vault = testVault(sodium);
  server = new FakeServer();
  spaceKey = generateSpaceKey(sodium);
});

const opener = (device: TestDevice) => jest.fn(() => Promise.resolve(device.session));

/** Lets the provider's open → start → sync chain settle. */
const settle = () => act(() => new Promise<void>((resolve) => setImmediate(resolve)));

describe('SyncProvider', () => {
  it('shows saved records once the local store has loaded', async () => {
    const device = await testDevice(server, spaceKey);
    await device.engine.create(TEST_SPACE, 'person', { name: 'Ada' });
    await device.engine.create(TEST_SPACE, 'note', { name: 'Not a person' });

    await renderWithProviders(
      <SyncProvider userId={USER} vault={vault} open={opener(device)}>
        <People />
      </SyncProvider>,
    );
    await settle();

    expect(screen.getByText('Ada')).toBeOnTheScreen();
    expect(screen.queryByText('Not a person')).not.toBeOnTheScreen();
  });

  it('re-renders after a local write and after changes arrive from another device', async () => {
    const user = userEvent.setup();
    const phone = await testDevice(server, spaceKey, { name: 'phone' });
    const laptop = await testDevice(server, spaceKey, { name: 'laptop' });
    await laptop.session.start();

    await renderWithProviders(
      <SyncProvider userId={USER} vault={vault} open={opener(phone)}>
        <People />
      </SyncProvider>,
    );
    await settle();
    await user.press(screen.getByRole('button', { name: 'Add Grace' }));
    expect(await screen.findByText('Grace')).toBeOnTheScreen();

    await laptop.engine.create(TEST_SPACE, 'person', { name: 'Ada' });
    await laptop.session.sync();
    await act(() => phone.session.sync());

    expect(screen.getByText('Ada')).toBeOnTheScreen();
  });

  it('shows offline status with the number of waiting changes', async () => {
    const user = userEvent.setup();
    const device = await testDevice(server, spaceKey);
    device.network.online = false;

    await renderWithProviders(
      <SyncProvider userId={USER} vault={vault} open={opener(device)}>
        <SyncStatus />
        <People />
      </SyncProvider>,
    );
    await settle();
    expect(screen.getByText('Offline')).toBeOnTheScreen();

    await user.press(screen.getByRole('button', { name: 'Add Grace' }));
    await settle();

    expect(screen.getByText('Offline · 1 change waiting')).toBeOnTheScreen();
  });

  it('stops syncing and wipes keys when unmounted (vault locked)', async () => {
    const device = await testDevice(server, spaceKey);

    const { unmount } = await renderWithProviders(
      <SyncProvider userId={USER} vault={vault} open={opener(device)}>
        <People />
      </SyncProvider>,
    );
    await settle();
    await act(() => unmount());

    expect(device.keyring.spaceIds()).toEqual([]);
    expect(device.network.listenerCount).toBe(0);
  });

  it('replaces the session when the vault changes', async () => {
    const first = await testDevice(server, spaceKey, { name: 'first' });
    const second = await testDevice(server, spaceKey, { name: 'second' });
    const open = jest.fn<Promise<SyncSession>, [string, UnlockedVault]>();
    open.mockResolvedValueOnce(first.session).mockResolvedValueOnce(second.session);

    const { rerender } = await renderWithProviders(
      <SyncProvider userId={USER} vault={vault} open={open}>
        <People />
      </SyncProvider>,
    );
    await settle();
    const nextVault = testVault(sodium);
    await rerender(
      <SyncProvider userId={USER} vault={nextVault} open={open}>
        <People />
      </SyncProvider>,
    );
    await settle();

    expect(open).toHaveBeenLastCalledWith(USER, nextVault);
    expect(first.keyring.spaceIds()).toEqual([]);
    expect(second.keyring.spaceIds()).toEqual([TEST_SPACE]);
  });

  it('disposes a session that finishes opening after unmount', async () => {
    const device = await testDevice(server, spaceKey);
    const pending: { resolve?: (session: SyncSession) => void } = {};
    const open = () =>
      new Promise<SyncSession>((resolve) => {
        pending.resolve = resolve;
      });

    const { unmount } = await renderWithProviders(
      <SyncProvider userId={USER} vault={vault} open={open}>
        <People />
      </SyncProvider>,
    );
    await act(() => unmount());
    pending.resolve?.(device.session);
    await settle();

    expect(device.keyring.spaceIds()).toEqual([]);
    expect(server.records.size).toBe(0);
  });

  it('shows an error if the session cannot be opened', async () => {
    const open = () => Promise.reject(new Error('database is locked'));

    await renderWithProviders(
      <SyncProvider userId={USER} vault={vault} open={open}>
        <SyncStatus />
      </SyncProvider>,
    );
    await settle();

    expect(screen.getByText("Couldn't sync. We'll try again soon.")).toBeOnTheScreen();
  });

  it('shows an error if the session cannot start', async () => {
    const device = await testDevice(server, spaceKey);
    jest.spyOn(device.engine, 'init').mockRejectedValue(new Error('corrupt store'));

    await renderWithProviders(
      <SyncProvider userId={USER} vault={vault} open={opener(device)}>
        <SyncStatus />
      </SyncProvider>,
    );
    await settle();

    expect(screen.getByText("Couldn't sync. We'll try again soon.")).toBeOnTheScreen();
  });

  it('opens the app session by default', async () => {
    const device = await testDevice(server, spaceKey);
    await device.engine.create(TEST_SPACE, 'person', { name: 'Ada' });
    jest.mocked(openAppSyncSession).mockResolvedValue(device.session);

    await renderWithProviders(
      <SyncProvider userId={USER} vault={vault}>
        <People />
      </SyncProvider>,
    );
    await settle();

    expect(openAppSyncSession).toHaveBeenCalledWith(USER, vault);
    expect(screen.getByText('Ada')).toBeOnTheScreen();
  });

  it.each([
    ['opening', () => Promise.reject(new Error('late open failure'))],
    [
      'starting',
      async () => {
        const device = await testDevice(server, spaceKey);
        jest.spyOn(device.session, 'start').mockRejectedValue(new Error('late start failure'));
        return device.session;
      },
    ],
  ])('ignores a failure while %s that arrives after unmount', async (_label, open) => {
    const pending: { release?: () => void } = {};
    const gate = new Promise<void>((resolve) => {
      pending.release = resolve;
    });
    const gated = async () => {
      await gate;
      return open();
    };

    const { unmount } = await renderWithProviders(
      <SyncProvider userId={USER} vault={vault} open={gated}>
        <SyncStatus />
      </SyncProvider>,
    );
    await act(() => unmount());
    pending.release?.();

    await expect(settle()).resolves.toBeUndefined();
  });

  it('renders children with no data while the session opens', async () => {
    const open = () => new Promise<SyncSession>(() => undefined);

    await renderWithProviders(
      <SyncProvider userId={USER} vault={vault} open={open}>
        <People />
        <SyncStatus />
      </SyncProvider>,
    );

    expect(screen.getByRole('button', { name: 'Add Grace' })).toBeOnTheScreen();
    expect(screen.queryByText(/Syncing|Offline|Couldn't/)).not.toBeOnTheScreen();
  });
});

describe('sync hooks', () => {
  function StatusProbe() {
    useSyncStatus();
    return null;
  }

  it.each([
    ['useEntities', () => <People />],
    ['useSyncStatus', () => <StatusProbe />],
  ])('%s throws outside <SyncProvider>', async (_name, ui) => {
    jest.spyOn(console, 'error').mockImplementation(() => undefined);

    await expect(renderWithProviders(ui())).rejects.toThrow('inside <SyncProvider>');
  });
});
