import { act, screen, userEvent } from '@testing-library/react-native';
import { router } from 'expo-router';

import PeopleScreen from '@/app/(app)/index';

import { createAppDevice, renderInApp, renderStillOpening } from '../../../../test/render-in-app';

// The real session needs Supabase and native SQLite; renderInApp injects an in-memory one.
jest.mock('@/lib/supabase', () => ({ supabase: { auth: {} } }));
jest.mock('@/lib/sync/app-session', () => ({ openAppSyncSession: jest.fn() }));
jest.mock('expo-sqlite/localStorage/install', () => ({}));
jest.mock('expo-router', () => ({
  ...jest.requireActual<object>('expo-router'),
  router: { push: jest.fn() },
}));

// Screen tests live outside src/app: Expo Router treats every file there as a route.
beforeEach(() => {
  jest.clearAllMocks();
});

describe('PeopleScreen', () => {
  it('lists people A–Z with their nickname and relationship', async () => {
    const app = await createAppDevice();
    await app.people.createPerson({ name: 'zoë', relationship: 'Neighbour' });
    await app.people.createPerson({ name: 'Ada Lovelace', nickname: 'Ada', relationship: 'Friend from uni' });
    await app.people.createPerson({ name: 'Émile' });
    await app.people.createPerson({ name: 'beatrice' });

    await renderInApp(<PeopleScreen />, app);

    expect(screen.getByRole('header', { name: 'People' })).toBeOnTheScreen();
    expect(screen.getAllByRole('link').map((link) => String(link.props.accessibilityLabel))).toEqual([
      'Ada Lovelace (Ada), Friend from uni',
      'beatrice',
      'Émile',
      'zoë, Neighbour',
    ]);
    expect(screen.getByText('Ada Lovelace (Ada)')).toBeOnTheScreen();
    expect(screen.getByText('Friend from uni')).toBeOnTheScreen();
  });

  it('opens the appearance settings', async () => {
    await renderInApp(<PeopleScreen />);

    await userEvent.setup().press(screen.getByRole('button', { name: 'Settings' }));

    expect(router.push).toHaveBeenCalledWith('/settings/appearance');
  });

  it('opens a person', async () => {
    const app = await createAppDevice();
    const id = await app.people.createPerson({ name: 'Grace' });
    await renderInApp(<PeopleScreen />, app);

    await userEvent.setup().press(screen.getByRole('link', { name: 'Grace' }));

    expect(router.push).toHaveBeenCalledWith(`/person/${id}`);
  });

  it('shows someone added on this device straight away', async () => {
    const { people } = await renderInApp(<PeopleScreen />);

    await act(async () => {
      await people.createPerson({ name: 'Grace' });
    });

    expect(screen.getByRole('link', { name: 'Grace' })).toBeOnTheScreen();
    expect(screen.queryByText('Who matters to you?')).not.toBeOnTheScreen();
  });

  it('invites you to add your first person when the list is empty', async () => {
    const user = userEvent.setup();
    await renderInApp(<PeopleScreen />);

    expect(screen.getByText('Who matters to you?')).toBeOnTheScreen();
    await user.press(screen.getByRole('button', { name: 'Add your first person' }));

    expect(router.push).toHaveBeenCalledWith('/person/new');
  });

  it('has an add button', async () => {
    await renderInApp(<PeopleScreen />);

    await userEvent.setup().press(screen.getByRole('button', { name: 'Add person' }));

    expect(router.push).toHaveBeenCalledWith('/person/new');
  });

  it("doesn't flash the empty state before the data on this device has loaded", async () => {
    await renderStillOpening(<PeopleScreen />);

    expect(screen.getByLabelText('Loading people')).toBeOnTheScreen();
    expect(screen.queryByText('Who matters to you?')).not.toBeOnTheScreen();
  });

  it('shows the sync status', async () => {
    const app = await createAppDevice();
    app.device.network.online = false;

    await renderInApp(<PeopleScreen />, app);

    expect(screen.getByRole('text', { name: 'Offline' })).toBeOnTheScreen();
  });
});
