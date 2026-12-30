import { screen, userEvent } from '@testing-library/react-native';
import { router, useLocalSearchParams } from 'expo-router';

import EditNoteScreen from '@/app/(app)/person/[id]/note/[noteId]';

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

async function renderNote({ noteId, personName }: { noteId?: string; personName?: string } = {}) {
  const app = await createAppDevice();
  const id = await app.people.createPerson({ name: 'Ada' });
  const other = await app.people.createPerson({ name: 'Grace' });
  const saved = await app.people.createNote({ personId: id, category: 'like', text: 'Tea', date: '2026-05-01' });
  jest
    .mocked(useLocalSearchParams)
    .mockReturnValue({ id: personName === 'Grace' ? other : id, noteId: noteId ?? saved });
  await renderInApp(<EditNoteScreen />, app);
  return { ...app, id, noteId: saved, user: userEvent.setup() };
}

describe('EditNoteScreen', () => {
  it('starts with the saved note, and saves changes', async () => {
    const { people, id, noteId, user } = await renderNote();

    expect(screen.getByRole('header', { name: 'Edit note' })).toBeOnTheScreen();
    expect(screen.getByRole('radio', { name: 'Like' })).toBeChecked();
    expect(screen.getByLabelText('Note')).toHaveDisplayValue('Tea');
    expect(screen.getByLabelText('Date')).toHaveDisplayValue('2026-05-01');

    await user.press(screen.getByRole('radio', { name: 'Dislike' }));
    await user.type(screen.getByLabelText('Note'), ' with milk');
    await user.clear(screen.getByLabelText('Date'));
    await user.press(screen.getByRole('button', { name: 'Save changes' }));

    expect(people.getNote(noteId)).toEqual({ id: noteId, personId: id, category: 'dislike', text: 'Tea with milk' });
    expect(router.back).toHaveBeenCalled();
  });

  it('asks before deleting', async () => {
    const { people, noteId, user } = await renderNote();

    await user.press(screen.getByRole('button', { name: 'Delete' }));
    expect(screen.getByRole('header', { name: 'Delete this note?' })).toBeOnTheScreen();
    await user.press(screen.getByRole('button', { name: 'Keep' }));
    expect(people.getNote(noteId)).not.toBeNull();

    await user.press(screen.getByRole('button', { name: 'Delete' }));
    await user.press(screen.getByRole('button', { name: 'Delete note' }));

    expect(people.getNote(noteId)).toBeNull();
    expect(router.back).toHaveBeenCalledTimes(1);
    // Still closing, not showing "not found".
    expect(screen.queryByRole('header', { name: 'Note not found' })).not.toBeOnTheScreen();
  });

  it("says so when the changes couldn't be saved", async () => {
    const { people, noteId, user } = await renderNote();
    await people.removeNote(noteId);

    await user.press(screen.getByRole('button', { name: 'Save changes' }));

    expect(screen.getByRole('alert')).toHaveTextContent("Couldn't save. Please try again.");
    expect(router.back).not.toHaveBeenCalled();
  });

  it.each([
    ["doesn't exist", { noteId: 'gone' }],
    ['belongs to someone else', { personName: 'Grace' }],
  ])('says so when the note %s', async (_, options) => {
    const { user } = await renderNote(options);

    expect(screen.getByRole('header', { name: 'Note not found' })).toBeOnTheScreen();
    await user.press(screen.getByRole('button', { name: 'Back to person' }));
    expect(router.dismissTo).toHaveBeenCalledWith(expect.stringMatching(/^\/person\//));
  });
});
