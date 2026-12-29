import { act, screen } from '@testing-library/react-native';
import { AccessibilityInfo } from 'react-native';

import { SyncContext } from '@/components/sync-provider';
import { LOCAL_ONLY_MESSAGE, SYNC_ERROR_MESSAGE, SyncStatus, syncStatusMessage } from '@/components/sync-status';
import type { SyncSession, SyncStatus as Status } from '@/lib/sync';

import { renderWithProviders } from '../../../test/render-with-providers';

jest.mock('@/lib/sync/app-session', () => ({ openAppSyncSession: jest.fn() }));

const UP_TO_DATE: Status = { online: true, syncing: false, pendingCount: 0, lastError: null };

/** Just enough of a SyncSession for the status hook, with a settable status. */
function fakeSession(initial: Status) {
  let status = initial;
  const listeners = new Set<() => void>();
  const session = {
    getStatus: () => status,
    subscribeStatus: (listener: () => void) => {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
  } as unknown as SyncSession;
  const set = (patch: Partial<Status>) => {
    status = { ...status, ...patch };
    for (const listener of listeners) listener();
  };
  return { session, set };
}

async function renderStatus(initial: Status, localOnly = false) {
  const fake = fakeSession(initial);
  await renderWithProviders(
    <SyncContext value={{ session: fake.session, openError: null, localOnly }}>
      <SyncStatus />
    </SyncContext>,
  );
  return fake;
}

describe('syncStatusMessage', () => {
  it.each<[string, Partial<Status>, string | null]>([
    ['up to date', {}, null],
    ['changes about to sync', { pendingCount: 2 }, null],
    ['offline', { online: false }, 'Offline'],
    ['offline with one change', { online: false, pendingCount: 1 }, 'Offline · 1 change waiting'],
    ['offline with changes', { online: false, pendingCount: 3 }, 'Offline · 3 changes waiting'],
    ['offline after an error', { online: false, lastError: new Error('x') }, 'Offline'],
    ['syncing', { syncing: true }, 'Syncing…'],
    ['syncing after an error', { syncing: true, lastError: new Error('x') }, 'Syncing…'],
    ['failed', { lastError: new Error('JWT expired') }, SYNC_ERROR_MESSAGE],
  ])('%s', (_label, patch, expected) => {
    expect(syncStatusMessage({ ...UP_TO_DATE, ...patch })).toBe(expected);
  });
});

describe('SyncStatus', () => {
  it("tells a guest their data is on this device only, not that it's waiting to sync", async () => {
    await renderStatus({ ...UP_TO_DATE, online: false, pendingCount: 3 }, true);

    expect(screen.getByLabelText(LOCAL_ONLY_MESSAGE)).toBeOnTheScreen();
    expect(screen.queryByText(/waiting/)).not.toBeOnTheScreen();
  });

  it('renders nothing when everything is up to date', async () => {
    await renderStatus(UP_TO_DATE);

    expect(screen.queryByText(/./)).not.toBeOnTheScreen();
  });

  it('marks itself busy while syncing, then disappears', async () => {
    const { set } = await renderStatus({ ...UP_TO_DATE, syncing: true });

    expect(screen.getByLabelText('Syncing…')).toBeBusy();

    await act(() => {
      set({ syncing: false });
    });

    expect(screen.queryByLabelText('Syncing…')).not.toBeOnTheScreen();
  });

  it('shows a short message without technical details and announces it', async () => {
    const announce = jest.spyOn(AccessibilityInfo, 'announceForAccessibility');
    announce.mockClear();

    await renderStatus({ ...UP_TO_DATE, lastError: new Error('permission denied for table records') });

    expect(screen.getByLabelText(SYNC_ERROR_MESSAGE)).not.toBeBusy();
    expect(screen.queryByText(/permission denied/)).not.toBeOnTheScreen();
    expect(announce).toHaveBeenCalledWith(SYNC_ERROR_MESSAGE);
    announce.mockRestore();
  });

  it('does not announce non-error states', async () => {
    const announce = jest.spyOn(AccessibilityInfo, 'announceForAccessibility');
    announce.mockClear();

    await renderStatus({ ...UP_TO_DATE, online: false, pendingCount: 2 });

    expect(screen.getByLabelText('Offline · 2 changes waiting')).toBeOnTheScreen();
    expect(announce).not.toHaveBeenCalled();
    announce.mockRestore();
  });
});
