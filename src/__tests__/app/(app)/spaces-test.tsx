import '../../../../test/mock-app-modules';

import { act, screen, userEvent } from '@testing-library/react-native';
import { router } from 'expo-router';

import PeopleScreen from '@/app/(app)/index';
import AddPersonScreen from '@/app/(app)/person/new';
import { ModelRepository } from '@/lib/model';

import { createAppDevice, renderInApp } from '../../../../test/render-in-app';

async function deviceWithFamily() {
  const app = await createAppDevice();
  const family = new ModelRepository(app.device.engine, await app.device.session.createSpace());
  await family.nameSpace('Family');
  await family.createPerson({ name: 'Grace' });
  await app.people.createPerson({ name: 'Ada' });
  return { ...app, family, user: userEvent.setup() };
}

describe('Spaces on PeopleScreen', () => {
  it('has no switcher with one space, but offers to make another', async () => {
    await renderInApp(<PeopleScreen />);

    expect(screen.queryByRole('radio')).not.toBeOnTheScreen();
    await userEvent.setup().press(screen.getByRole('button', { name: 'New shared space' }));

    expect(router.push).toHaveBeenCalledWith('/space/new');
  });

  it('starts on "My people", and shows only the selected space', async () => {
    const { user, ...app } = await deviceWithFamily();
    await renderInApp(<PeopleScreen />, app);

    expect(screen.getByRole('radio', { name: 'My people' })).toBeChecked();
    expect(screen.getByRole('link', { name: 'Ada' })).toBeOnTheScreen();
    expect(screen.queryByRole('link', { name: 'Grace' })).not.toBeOnTheScreen();

    await user.press(screen.getByRole('radio', { name: 'Family' }));

    expect(screen.getByRole('radio', { name: 'Family' })).toBeChecked();
    expect(screen.getByRole('link', { name: 'Grace' })).toBeOnTheScreen();
    expect(screen.queryByRole('link', { name: 'Ada' })).not.toBeOnTheScreen();
  });

  it('puts new people in the selected space', async () => {
    const { user, family, ...app } = await deviceWithFamily();
    await renderInApp(
      <>
        <PeopleScreen />
        <AddPersonScreen />
      </>,
      app,
    );

    await user.press(screen.getByRole('radio', { name: 'Family' }));
    await user.type(screen.getByLabelText('Name'), 'Hedy');
    await user.press(screen.getByRole('button', { name: 'Save person' }));

    expect(family.listPeople().map(({ name }) => name)).toEqual(['Grace', 'Hedy']);
    expect(app.people.listPeople().map(({ name }) => name)).toEqual(['Ada']);
  });

  it('shows the switcher as soon as another space appears', async () => {
    const { device } = await renderInApp(<PeopleScreen />);

    await act(async () => {
      await device.session.createSpace();
    });

    expect(screen.getByRole('radio', { name: 'Shared space' })).not.toBeChecked();
  });
});
