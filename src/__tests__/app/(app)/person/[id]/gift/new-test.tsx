import '../../../../../../../test/mock-app-modules';

import { screen, userEvent } from '@testing-library/react-native';
import { router, useLocalSearchParams } from 'expo-router';
import { AccessibilityInfo } from 'react-native';

import AddGiftScreen from '@/app/(app)/person/[id]/gift/new';

import { createAppDevice, renderInApp } from '../../../../../../../test/render-in-app';

async function renderForm({ withOccasions = false } = {}) {
  const app = await createAppDevice();
  const id = await app.people.createPerson({ name: 'Ada' });
  if (withOccasions) {
    await app.people.createOccasion({ personId: id, type: 'birthday', month: 12, day: 10 });
    await app.people.createOccasion({ personId: id, type: 'anniversary', month: 7, day: 8 });
    await app.people.createOccasion({ personId: id, type: 'custom', label: 'Graduation', month: 6, day: 1 });
  }
  jest.mocked(useLocalSearchParams).mockReturnValue({ id });
  await renderInApp(<AddGiftScreen />, app);
  return { ...app, id, user: userEvent.setup() };
}

describe('AddGiftScreen', () => {
  it('saves every field, and closes', async () => {
    const { people, id, user } = await renderForm({ withOccasions: true });

    expect(screen.getByRole('header', { name: 'Add a gift idea' })).toBeOnTheScreen();
    await user.type(screen.getByLabelText('Gift'), 'Fountain pen');
    await user.type(screen.getByLabelText('Link'), 'https://shop.example/pen');
    await user.type(screen.getByLabelText('Price'), '£20');
    await user.press(screen.getByRole('radio', { name: 'Bought' }));
    expect(screen.getByRole('radio', { name: 'None' })).toBeChecked();
    expect(screen.getByRole('radio', { name: 'Birthday' })).toBeOnTheScreen();
    expect(screen.getByRole('radio', { name: 'Anniversary' })).toBeOnTheScreen();
    await user.press(screen.getByRole('radio', { name: 'Graduation' }));
    await user.press(screen.getByRole('button', { name: 'Save gift' }));

    const graduation = people.occasionsFor(id).find((occasion) => occasion.label === 'Graduation');
    expect(people.giftsFor(id)).toEqual([
      expect.objectContaining({
        title: 'Fountain pen',
        url: 'https://shop.example/pen',
        price: '£20',
        status: 'bought',
        occasionId: graduation?.id,
      }),
    ]);
    expect(router.back).toHaveBeenCalledTimes(1);
  });

  it('needs only a title, and saves as an idea', async () => {
    const { people, id, user } = await renderForm();

    expect(screen.queryByText('Occasion')).not.toBeOnTheScreen();
    await user.type(screen.getByLabelText('Gift'), 'Socks');
    await user.press(screen.getByRole('button', { name: 'Save gift' }));

    const [gift] = people.giftsFor(id);
    expect(gift).toEqual({ id: gift?.id, personId: id, title: 'Socks', status: 'idea' });
  });

  it('needs a title', async () => {
    const { people, id, user } = await renderForm();

    await user.press(screen.getByRole('button', { name: 'Save gift' }));

    expect(screen.getByText('Gift is required.')).toBeOnTheScreen();
    expect(people.giftsFor(id)).toEqual([]);
  });

  it("shows and announces an error for a link that isn't a web address", async () => {
    const announce = jest.spyOn(AccessibilityInfo, 'announceForAccessibility');
    const { people, id, user } = await renderForm();

    await user.type(screen.getByLabelText('Gift'), 'Socks');
    await user.type(screen.getByLabelText('Link'), 'javascript:alert(1)');
    await user.press(screen.getByRole('button', { name: 'Save gift' }));

    const message = 'Link must be a web address starting with http:// or https://.';
    expect(screen.getByText(message)).toBeOnTheScreen();
    expect(announce).toHaveBeenCalledWith(`Link: ${message}`);
    expect(people.giftsFor(id)).toEqual([]);
    expect(router.back).not.toHaveBeenCalled();
  });

  it('closes without saving on Cancel', async () => {
    const { people, id, user } = await renderForm();

    await user.type(screen.getByLabelText('Gift'), 'Socks');
    await user.press(screen.getByRole('button', { name: 'Cancel' }));

    expect(people.giftsFor(id)).toEqual([]);
    expect(router.back).toHaveBeenCalled();
  });
});
