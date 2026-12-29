import { screen, userEvent } from '@testing-library/react-native';
import { router, useLocalSearchParams } from 'expo-router';

import EditPersonScreen from '@/app/(app)/person/[id]/edit';

import { createAppDevice, renderInApp, renderStillOpening } from '../../../../../../test/render-in-app';

// The real session needs Supabase and native SQLite; renderInApp injects an in-memory one.
jest.mock('@/lib/supabase', () => ({ supabase: { auth: {} } }));
jest.mock('@/lib/sync/app-session', () => ({ openAppSyncSession: jest.fn() }));
jest.mock('expo-sqlite/localStorage/install', () => ({}));
jest.mock('expo-router', () => ({
  ...jest.requireActual<object>('expo-router'),
  router: {
    push: jest.fn(),
    replace: jest.fn(),
    back: jest.fn(),
    dismissTo: jest.fn(),
    canGoBack: jest.fn(() => true),
  },
  useLocalSearchParams: jest.fn(() => ({})),
}));

beforeEach(() => {
  jest.clearAllMocks();
});

async function renderPerson() {
  const app = await createAppDevice();
  const id = await app.people.createPerson({ name: 'Ada Lovelace', nickname: 'Ada', relationship: 'Friend' });
  jest.mocked(useLocalSearchParams).mockReturnValue({ id });
  await renderInApp(<EditPersonScreen />, app);
  return { ...app, id, user: userEvent.setup() };
}

describe('EditPersonScreen', () => {
  it('starts with the saved details, and saves changes', async () => {
    const { people, id, user } = await renderPerson();

    expect(screen.getByRole('header', { name: 'Edit person' })).toBeOnTheScreen();
    expect(screen.getByLabelText('Name')).toHaveDisplayValue('Ada Lovelace');
    expect(screen.getByLabelText('Nickname')).toHaveDisplayValue('Ada');
    expect(screen.getByLabelText('Relationship')).toHaveDisplayValue('Friend');

    await user.clear(screen.getByLabelText('Relationship'));
    await user.type(screen.getByLabelText('Relationship'), 'Best friend');
    await user.press(screen.getByRole('button', { name: 'Save changes' }));

    expect(people.getPerson(id)).toEqual({ id, name: 'Ada Lovelace', nickname: 'Ada', relationship: 'Best friend' });
    expect(router.back).toHaveBeenCalled();
  });

  it('removes a nickname that was cleared', async () => {
    const { people, id, user } = await renderPerson();
    jest.mocked(router.canGoBack).mockReturnValueOnce(false);

    await user.clear(screen.getByLabelText('Nickname'));
    await user.clear(screen.getByLabelText('Relationship'));
    await user.press(screen.getByRole('button', { name: 'Save changes' }));

    expect(people.getPerson(id)).toEqual({ id, name: 'Ada Lovelace' });
    // Opened from a link: there's no form to close, so go to the person.
    expect(router.replace).toHaveBeenCalledWith(`/person/${id}`);
  });

  it("won't save without a name", async () => {
    const { people, id, user } = await renderPerson();

    await user.clear(screen.getByLabelText('Name'));
    await user.press(screen.getByRole('button', { name: 'Save changes' }));

    expect(screen.getByText('Name is required.')).toBeOnTheScreen();
    expect(people.getPerson(id)?.name).toBe('Ada Lovelace');
  });

  it('closes without saving on Cancel', async () => {
    const { people, id, user } = await renderPerson();

    await user.type(screen.getByLabelText('Name'), ' Byron');
    await user.press(screen.getByRole('button', { name: 'Cancel' }));

    expect(router.back).toHaveBeenCalled();
    expect(people.getPerson(id)?.name).toBe('Ada Lovelace');
  });

  it("says so when the person doesn't exist", async () => {
    jest.mocked(useLocalSearchParams).mockReturnValue({ id: 'gone' });
    await renderInApp(<EditPersonScreen />);

    expect(screen.getByRole('header', { name: 'Person not found' })).toBeOnTheScreen();
  });

  it('waits for the data on this device to load', async () => {
    await renderStillOpening(<EditPersonScreen />);

    expect(screen.getByLabelText('Loading')).toBeOnTheScreen();
  });
});
