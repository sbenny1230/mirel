import { act, fireEvent, screen, userEvent } from '@testing-library/react-native';
import { router } from 'expo-router';
import { AccessibilityInfo } from 'react-native';

import AddPersonScreen from '@/app/(app)/person/new';
import type { Person } from '@/lib/model';

import { createAppDevice, renderInApp, renderStillOpening } from '../../../../../test/render-in-app';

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

const withoutIds = (people: readonly Person[]) => people.map(({ id: _id, ...rest }) => rest);

describe('AddPersonScreen', () => {
  it('saves a new person and closes the form', async () => {
    const user = userEvent.setup();
    const { people } = await renderInApp(<AddPersonScreen />);

    expect(screen.getByRole('header', { name: 'Add a person' })).toBeOnTheScreen();
    await user.type(screen.getByLabelText('Name'), '  Ada Lovelace ');
    await user.type(screen.getByLabelText('Nickname'), 'Ada');
    await user.type(screen.getByLabelText('Relationship'), 'Friend from uni');
    await user.press(screen.getByRole('button', { name: 'Save person' }));

    expect(withoutIds(people.listPeople())).toEqual([
      { name: 'Ada Lovelace', nickname: 'Ada', relationship: 'Friend from uni' },
    ]);
    expect(router.back).toHaveBeenCalled();
  });

  it('saves from the keyboard on the last field', async () => {
    const user = userEvent.setup();
    const { people } = await renderInApp(<AddPersonScreen />);

    await user.type(screen.getByLabelText('Name'), 'Grace');
    await user.type(screen.getByLabelText('Relationship'), 'Aunt', { submitEditing: true });

    expect(withoutIds(people.listPeople())).toEqual([{ name: 'Grace', relationship: 'Aunt' }]);
  });

  it('shows and announces the error next to the name when it is missing', async () => {
    const user = userEvent.setup();
    const announce = jest.spyOn(AccessibilityInfo, 'announceForAccessibility');
    const { people } = await renderInApp(<AddPersonScreen />);

    await user.type(screen.getByLabelText('Nickname'), 'Ada');
    await user.press(screen.getByRole('button', { name: 'Save person' }));

    expect(screen.getByText('Name is required.')).toBeOnTheScreen();
    expect(screen.getByLabelText('Name').props.accessibilityHint).toBe('Name is required.');
    expect(announce).toHaveBeenCalledWith('Name: Name is required.');
    expect(people.listPeople()).toEqual([]);
    expect(router.back).not.toHaveBeenCalled();

    // The message goes once they start fixing it.
    await user.type(screen.getByLabelText('Name'), 'A');
    expect(screen.queryByText('Name is required.')).not.toBeOnTheScreen();
  });

  it("says so when the person couldn't be saved", async () => {
    const user = userEvent.setup();
    const app = await createAppDevice();
    jest.spyOn(app.device.engine, 'create').mockRejectedValueOnce(new Error('disk full'));
    await renderInApp(<AddPersonScreen />, app);

    await user.type(screen.getByLabelText('Name'), 'Grace');
    await user.press(screen.getByRole('button', { name: 'Save person' }));

    expect(screen.getByRole('alert')).toHaveTextContent("Couldn't save. Please try again.");
    expect(screen.getByRole('button', { name: 'Save person' })).toBeEnabled();
  });

  it('only saves once, and locks the form while saving', async () => {
    const app = await createAppDevice();
    let finish: () => void = () => undefined;
    const create = jest.spyOn(app.device.engine, 'create').mockImplementation(
      () =>
        new Promise((resolve) => {
          finish = () => {
            resolve('id-1');
          };
        }),
    );
    await renderInApp(<AddPersonScreen />, app);
    const user = userEvent.setup();
    await user.type(screen.getByLabelText('Name'), 'Grace');

    await user.press(screen.getByRole('button', { name: 'Save person' }));
    expect(screen.getByRole('button', { name: 'Save person' })).toBeDisabled();
    expect(screen.getByRole('button', { name: 'Save person' })).toBeBusy();
    expect(screen.getByRole('button', { name: 'Cancel' })).toBeDisabled();
    // A second save from the keyboard while the first is still running.
    void fireEvent(screen.getByLabelText('Relationship'), 'submitEditing');
    await act(async () => {
      finish();
      await Promise.resolve();
    });

    expect(create).toHaveBeenCalledTimes(1);
  });

  it('closes without saving on Cancel, even when opened from a link', async () => {
    const user = userEvent.setup();
    jest.mocked(router.canGoBack).mockReturnValueOnce(false);
    const { people } = await renderInApp(<AddPersonScreen />);

    await user.type(screen.getByLabelText('Name'), 'Grace');
    await user.press(screen.getByRole('button', { name: 'Cancel' }));

    expect(router.replace).toHaveBeenCalledWith('/');
    expect(people.listPeople()).toEqual([]);
  });

  it('waits for the data on this device to load', async () => {
    await renderStillOpening(<AddPersonScreen />);

    expect(screen.getByLabelText('Loading')).toBeOnTheScreen();
  });
});
