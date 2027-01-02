import '../../../../../../test/mock-app-modules';

import { act, screen, userEvent } from '@testing-library/react-native';
import { router, useLocalSearchParams } from 'expo-router';

import PersonScreen from '@/app/(app)/person/[id]/index';

import { createAppDevice, renderInApp } from '../../../../../../test/render-in-app';

async function renderPerson() {
  const app = await createAppDevice();
  const id = await app.people.createPerson({ name: 'Ada' });
  jest.mocked(useLocalSearchParams).mockReturnValue({ id });
  await renderInApp(<PersonScreen />, app);
  return { ...app, id, user: userEvent.setup() };
}

describe('Notes on PersonScreen', () => {
  it('prompts for a first note', async () => {
    const { id, user } = await renderPerson();

    expect(screen.getByRole('header', { name: 'Notes' })).toBeOnTheScreen();
    expect(screen.getByText('What do they love?')).toBeOnTheScreen();
    await user.press(screen.getByRole('button', { name: 'Add note' }));

    expect(router.push).toHaveBeenCalledWith(`/person/${id}/note/new`);
  });

  it('groups notes by category, and hides empty categories', async () => {
    const { people, id } = await renderPerson();
    const other = await people.createPerson({ name: 'Grace' });

    await act(async () => {
      await people.createNote({ personId: id, category: 'moment', text: 'Met in Paris', date: '2020-05-01' });
      await people.createNote({ personId: id, category: 'moment', text: 'Moved house', date: '2026-05-01' });
      await people.createNote({ personId: id, category: 'like', text: 'Poetry' });
      await people.createNote({ personId: other, category: 'dislike', text: 'Rain' });
    });

    expect(screen.queryByText('What do they love?')).not.toBeOnTheScreen();
    expect(screen.queryByText('Rain')).not.toBeOnTheScreen();
    const headers = screen.getAllByRole('header').map((header) => header.props.children as unknown);
    // Other sections may follow.
    expect(headers.slice(0, 4)).toEqual(['Ada', 'Notes', 'Likes', 'Moments']);
    expect(headers).not.toEqual(expect.arrayContaining(['Dislikes']));
    const notes = screen.getAllByRole('button', { name: /Poetry|Met in Paris|Moved house/ });
    expect(notes.map((row) => row.props.accessibilityLabel as unknown)).toEqual([
      'Poetry',
      expect.stringMatching(/^Moved house, .*2026/),
      expect.stringMatching(/^Met in Paris, .*2020/),
    ]);
  });

  it('opens a note to edit it', async () => {
    const { people, id, user } = await renderPerson();
    let noteId = '';
    await act(async () => {
      noteId = await people.createNote({ personId: id, category: 'like', text: 'Poetry' });
    });

    await user.press(screen.getByRole('button', { name: 'Poetry' }));

    expect(router.push).toHaveBeenCalledWith(`/person/${id}/note/${noteId}`);
  });
});
