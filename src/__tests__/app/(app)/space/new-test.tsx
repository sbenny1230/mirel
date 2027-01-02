import '../../../../../test/mock-app-modules';

import { screen, userEvent } from '@testing-library/react-native';
import { router } from 'expo-router';
import { AccessibilityInfo } from 'react-native';

import PeopleScreen from '@/app/(app)/index';
import NewSpaceScreen from '@/app/(app)/space/new';
import { ModelRepository } from '@/lib/model';

import { createAppDevice, renderInApp, renderStillOpening } from '../../../../../test/render-in-app';

type DeviceOptions = Parameters<typeof createAppDevice>[0];

/** The form over the people list, as on a phone. */
async function renderForm(options?: DeviceOptions) {
  const app = await createAppDevice(options);
  await renderInApp(
    <>
      <PeopleScreen />
      <NewSpaceScreen />
    </>,
    app,
  );
  return { ...app, user: userEvent.setup() };
}

describe('NewSpaceScreen', () => {
  it('makes a named space, selects it and closes', async () => {
    const announce = jest.spyOn(AccessibilityInfo, 'announceForAccessibility');
    const { device, people, user } = await renderForm();
    await people.createPerson({ name: 'Ada' });

    expect(screen.getByRole('header', { name: 'New shared space' })).toBeOnTheScreen();
    await user.type(screen.getByLabelText('Name'), ' Family ');
    await user.press(screen.getByRole('button', { name: 'Create space' }));

    const [, spaceId = ''] = device.session.getSpaceIds();
    expect(new ModelRepository(device.engine, spaceId).getSpaceMeta()?.name).toBe('Family');
    expect(announce).toHaveBeenCalledWith('Family created and selected');
    expect(router.back).toHaveBeenCalledTimes(1);
    expect(screen.getByRole('radio', { name: 'Family' })).toBeChecked();
    expect(screen.queryByRole('link', { name: 'Ada' })).not.toBeOnTheScreen();
  });

  it('needs a name, and makes nothing without one', async () => {
    const { device, user } = await renderForm();

    await user.press(screen.getByRole('button', { name: 'Create space' }));

    expect(screen.getByText('Name is required.')).toBeOnTheScreen();
    expect(device.session.getSpaceIds()).toHaveLength(1);
    expect(router.back).not.toHaveBeenCalled();
  });

  it("says so when the space couldn't be made", async () => {
    const { device, user } = await renderForm({ registerSpace: () => Promise.reject(new Error('offline')) });

    await user.type(screen.getByLabelText('Name'), 'Family');
    await user.press(screen.getByRole('button', { name: 'Create space' }));

    expect(screen.getByRole('alert')).toHaveTextContent("Couldn't save. Please try again.");
    expect(device.session.getSpaceIds()).toHaveLength(1);
  });

  it('names the space it already made when only naming it failed', async () => {
    const { device, user } = await renderForm();
    jest.spyOn(device.engine, 'create').mockRejectedValueOnce(new Error('disk full'));

    await user.type(screen.getByLabelText('Name'), 'Family');
    await user.press(screen.getByRole('button', { name: 'Create space' }));
    expect(screen.getByRole('alert')).toBeOnTheScreen();
    await user.press(screen.getByRole('button', { name: 'Create space' }));

    expect(screen.getByRole('radio', { name: 'Family' })).toBeChecked();
    expect(device.session.getSpaceIds()).toHaveLength(2);
  });

  it('closes on Cancel', async () => {
    const { device, user } = await renderForm();

    await user.press(screen.getByRole('button', { name: 'Cancel' }));

    expect(router.back).toHaveBeenCalled();
    expect(device.session.getSpaceIds()).toHaveLength(1);
  });

  it('waits for the data on this device to load', async () => {
    await renderStillOpening(<NewSpaceScreen />);

    expect(screen.getByLabelText('Loading')).toBeOnTheScreen();
  });
});
