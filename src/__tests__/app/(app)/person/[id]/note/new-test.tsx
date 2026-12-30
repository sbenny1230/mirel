import { screen, userEvent } from '@testing-library/react-native';
import { router, useLocalSearchParams } from 'expo-router';
import { AccessibilityInfo } from 'react-native';

import AddNoteScreen from '@/app/(app)/person/[id]/note/new';

import { createAppDevice, renderInApp } from '../../../../../../../test/render-in-app';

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

async function renderForm() {
  const app = await createAppDevice();
  const id = await app.people.createPerson({ name: 'Ada' });
  jest.mocked(useLocalSearchParams).mockReturnValue({ id });
  await renderInApp(<AddNoteScreen />, app);
  return { ...app, id, user: userEvent.setup() };
}

describe('AddNoteScreen', () => {
  it('saves a note in the chosen category, and closes', async () => {
    const { people, id, user } = await renderForm();

    expect(screen.getByRole('header', { name: 'Add a note' })).toBeOnTheScreen();
    expect(screen.getByRole('radio', { name: 'Like' })).toBeChecked();
    await user.press(screen.getByRole('radio', { name: 'Moment' }));
    expect(screen.getByRole('radio', { name: 'Moment' })).toBeChecked();
    expect(screen.getByRole('radio', { name: 'Like' })).not.toBeChecked();
    await user.type(screen.getByLabelText('Note'), 'Met in Paris');
    await user.type(screen.getByLabelText('Date'), '2026-05-01');
    await user.press(screen.getByRole('button', { name: 'Save note' }));

    expect(people.notesFor(id)).toEqual([
      expect.objectContaining({ category: 'moment', text: 'Met in Paris', date: '2026-05-01' }),
    ]);
    expect(router.back).toHaveBeenCalledTimes(1);
  });

  it('saves without a date, while offline', async () => {
    const { device, people, id, user } = await renderForm();
    device.transport.online = false;

    await user.type(screen.getByLabelText('Note'), 'Poetry');
    await user.press(screen.getByRole('button', { name: 'Save note' }));

    expect(people.notesFor(id)).toEqual([expect.objectContaining({ category: 'like', text: 'Poetry' })]);
    expect(people.notesFor(id)[0]).not.toHaveProperty('date');
  });

  it.each([
    ['no text', '', '', 'Note is required.', 'Note'],
    ['a date that does not exist', 'x', '2026-02-30', 'Date must be a real date written as YYYY-MM-DD.', 'Date'],
  ])('shows and announces %s next to its field', async (_, text, date, message, field) => {
    const announce = jest.spyOn(AccessibilityInfo, 'announceForAccessibility');
    const { people, id, user } = await renderForm();

    if (text) await user.type(screen.getByLabelText('Note'), text);
    if (date) await user.type(screen.getByLabelText('Date'), date);
    await user.press(screen.getByRole('button', { name: 'Save note' }));

    expect(screen.getByText(message)).toBeOnTheScreen();
    expect(announce).toHaveBeenCalledWith(`${field}: ${message}`);
    expect(people.notesFor(id)).toEqual([]);
    expect(router.back).not.toHaveBeenCalled();

    // Fixing the field clears the message.
    await user.type(screen.getByLabelText(field), '1');
    expect(screen.queryByText(message)).not.toBeOnTheScreen();
  });

  it('closes without saving on Cancel', async () => {
    const { people, id, user } = await renderForm();

    await user.type(screen.getByLabelText('Note'), 'Poetry');
    await user.press(screen.getByRole('button', { name: 'Cancel' }));

    expect(people.notesFor(id)).toEqual([]);
    expect(router.back).toHaveBeenCalled();
  });
});
