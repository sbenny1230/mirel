import { act, screen, userEvent } from '@testing-library/react-native';
import { router, useLocalSearchParams } from 'expo-router';
import { AccessibilityInfo } from 'react-native';

import PersonScreen from '@/app/(app)/person/[id]/index';
import { ModelRepository, type PersonInput } from '@/lib/model';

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

async function renderPerson(
  input: PersonInput = { name: 'Ada Lovelace', nickname: 'Ada', relationship: 'Friend from uni' },
) {
  const app = await createAppDevice();
  const id = await app.people.createPerson(input);
  jest.mocked(useLocalSearchParams).mockReturnValue({ id });
  await renderInApp(<PersonScreen />, app);
  return { ...app, id, user: userEvent.setup() };
}

describe('PersonScreen', () => {
  it("shows the person's details", async () => {
    await renderPerson();

    expect(screen.getByRole('header', { name: 'Ada Lovelace' })).toBeOnTheScreen();
    expect(screen.getByText('Nickname')).toBeOnTheScreen();
    expect(screen.getByText('Ada')).toBeOnTheScreen();
    expect(screen.getByText('Friend from uni')).toBeOnTheScreen();
  });

  it('opens and edits someone in a space that is not selected', async () => {
    const app = await createAppDevice();
    const family = new ModelRepository(app.device.engine, await app.device.session.createSpace());
    const id = await family.createPerson({ name: 'Grace' });
    jest.mocked(useLocalSearchParams).mockReturnValue({ id });
    await renderInApp(<PersonScreen />, app);
    const user = userEvent.setup();

    expect(screen.getByRole('header', { name: 'Grace' })).toBeOnTheScreen();
    await user.press(screen.getByRole('button', { name: 'Delete' }));
    await user.press(screen.getByRole('button', { name: 'Delete Grace' }));

    expect(family.getPerson(id)).toBeNull();
  });

  it('leaves out details that are empty', async () => {
    await renderPerson({ name: 'Grace' });

    expect(screen.getByRole('header', { name: 'Grace' })).toBeOnTheScreen();
    expect(screen.queryByText('Nickname')).not.toBeOnTheScreen();
    expect(screen.queryByText('Relationship')).not.toBeOnTheScreen();
  });

  it('shows edits straight away', async () => {
    const { people, id } = await renderPerson();

    await act(async () => {
      await people.updatePerson(id, { name: 'Augusta Ada King' });
    });

    expect(screen.getByRole('header', { name: 'Augusta Ada King' })).toBeOnTheScreen();
  });

  it('opens the edit form', async () => {
    const { id, user } = await renderPerson();

    await user.press(screen.getByRole('button', { name: 'Edit' }));

    expect(router.push).toHaveBeenCalledWith(`/person/${id}/edit`);
  });

  it('goes back to the list', async () => {
    const { user } = await renderPerson();

    await user.press(screen.getByRole('button', { name: 'Back to people' }));

    expect(router.dismissTo).toHaveBeenCalledWith('/');
  });

  it('asks before deleting, and says what else goes', async () => {
    const announce = jest.spyOn(AccessibilityInfo, 'announceForAccessibility');
    const { people, id, user } = await renderPerson();

    await user.press(screen.getByRole('button', { name: 'Delete' }));

    expect(screen.getByRole('header', { name: 'Delete Ada Lovelace?' })).toBeOnTheScreen();
    expect(
      screen.getByText("Their notes, dates and gift ideas will be deleted too. You can't undo this."),
    ).toBeOnTheScreen();
    expect(announce).toHaveBeenCalledWith(
      "Delete Ada Lovelace? Their notes, dates and gift ideas will be deleted too. You can't undo this.",
    );

    await user.press(screen.getByRole('button', { name: 'Keep' }));

    expect(screen.queryByRole('header', { name: 'Delete Ada Lovelace?' })).not.toBeOnTheScreen();
    expect(people.getPerson(id)).not.toBeNull();
  });

  it('deletes the person with their notes, then goes back to the list', async () => {
    const { people, id, user } = await renderPerson();
    await act(async () => {
      await people.createNote({ personId: id, category: 'like', text: 'Poetry' });
    });

    await user.press(screen.getByRole('button', { name: 'Delete' }));
    await user.press(screen.getByRole('button', { name: 'Delete Ada Lovelace' }));

    expect(people.getPerson(id)).toBeNull();
    expect(people.listNotes()).toEqual([]);
    expect(router.dismissTo).toHaveBeenCalledWith('/');
    // On its way out, not showing "not found".
    expect(screen.queryByRole('header', { name: 'Person not found' })).not.toBeOnTheScreen();
  });

  it("says so when the person couldn't be deleted", async () => {
    const { device, people, id, user } = await renderPerson();
    jest.spyOn(device.engine, 'remove').mockRejectedValueOnce(new Error('disk full'));

    await user.press(screen.getByRole('button', { name: 'Delete' }));
    await user.press(screen.getByRole('button', { name: 'Delete Ada Lovelace' }));

    expect(screen.getByRole('alert')).toHaveTextContent("Couldn't delete. Please try again.");
    expect(screen.getByRole('button', { name: 'Delete Ada Lovelace' })).toBeEnabled();
    expect(people.getPerson(id)).not.toBeNull();
    expect(router.dismissTo).not.toHaveBeenCalled();
  });

  it("says so when the person doesn't exist, with a way back", async () => {
    jest.mocked(useLocalSearchParams).mockReturnValue({ id: 'gone' });
    await renderInApp(<PersonScreen />);

    expect(screen.getByRole('header', { name: 'Person not found' })).toBeOnTheScreen();
    await userEvent.setup().press(screen.getByRole('button', { name: 'Back to people' }));

    expect(router.replace).toHaveBeenCalledWith('/');
  });

  it('waits for the data on this device to load', async () => {
    await renderStillOpening(<PersonScreen />);

    expect(screen.getByLabelText('Loading')).toBeOnTheScreen();
    expect(screen.queryByRole('header', { name: 'Person not found' })).not.toBeOnTheScreen();
  });
});
