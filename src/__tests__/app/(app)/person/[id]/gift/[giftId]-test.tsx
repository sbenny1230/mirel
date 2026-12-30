import '../../../../../../../test/mock-app-modules';

import { screen, userEvent } from '@testing-library/react-native';
import { router, useLocalSearchParams } from 'expo-router';

import EditGiftScreen from '@/app/(app)/person/[id]/gift/[giftId]';

import { createAppDevice, renderInApp } from '../../../../../../../test/render-in-app';

async function renderGift({ giftId, asOther = false }: { giftId?: string; asOther?: boolean } = {}) {
  const app = await createAppDevice();
  const id = await app.people.createPerson({ name: 'Ada' });
  const other = await app.people.createPerson({ name: 'Grace' });
  const birthday = await app.people.createOccasion({ personId: id, type: 'birthday', month: 12, day: 10 });
  const saved = await app.people.createGift({
    personId: id,
    title: 'Pen',
    url: 'https://shop.example/pen',
    price: '£20',
    occasionId: birthday,
  });
  jest.mocked(useLocalSearchParams).mockReturnValue({ id: asOther ? other : id, giftId: giftId ?? saved });
  const render = () => renderInApp(<EditGiftScreen />, app);
  return { ...app, id, birthday, giftId: saved, render, user: userEvent.setup() };
}

describe('EditGiftScreen', () => {
  it('starts with the saved gift, and clears what was emptied', async () => {
    const { people, id, giftId, render, user } = await renderGift();
    await render();

    expect(screen.getByRole('header', { name: 'Edit gift' })).toBeOnTheScreen();
    expect(screen.getByLabelText('Gift')).toHaveDisplayValue('Pen');
    expect(screen.getByLabelText('Link')).toHaveDisplayValue('https://shop.example/pen');
    expect(screen.getByRole('radio', { name: 'Idea' })).toBeChecked();
    expect(screen.getByRole('radio', { name: 'Birthday' })).toBeChecked();

    await user.clear(screen.getByLabelText('Link'));
    await user.clear(screen.getByLabelText('Price'));
    await user.press(screen.getByRole('radio', { name: 'Given' }));
    await user.press(screen.getByRole('radio', { name: 'None' }));
    await user.press(screen.getByRole('button', { name: 'Save changes' }));

    expect(people.getGift(giftId)).toEqual({ id: giftId, personId: id, title: 'Pen', status: 'given' });
    expect(router.back).toHaveBeenCalled();
  });

  it('can still be saved after its occasion was deleted', async () => {
    const { people, giftId, birthday, render, user } = await renderGift();
    await people.removeOccasion(birthday);
    await render();

    await user.press(screen.getByRole('button', { name: 'Save changes' }));

    expect(people.getGift(giftId)).not.toHaveProperty('occasionId');
    expect(router.back).toHaveBeenCalled();
  });

  it('asks before deleting', async () => {
    const { people, giftId, render, user } = await renderGift();
    await render();

    await user.press(screen.getByRole('button', { name: 'Delete' }));
    expect(screen.getByRole('header', { name: 'Delete this gift?' })).toBeOnTheScreen();
    expect(people.getGift(giftId)).not.toBeNull();
    await user.press(screen.getByRole('button', { name: 'Delete gift' }));

    expect(people.getGift(giftId)).toBeNull();
    expect(router.back).toHaveBeenCalledTimes(1);
  });

  it.each([
    ["doesn't exist", { giftId: 'gone' }],
    ['belongs to someone else', { asOther: true }],
  ])('says so when the gift %s', async (_, options) => {
    const { render, user } = await renderGift(options);
    await render();

    expect(screen.getByRole('header', { name: 'Gift not found' })).toBeOnTheScreen();
    await user.press(screen.getByRole('button', { name: 'Back to person' }));
    expect(router.dismissTo).toHaveBeenCalled();
  });
});
