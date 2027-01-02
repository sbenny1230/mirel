import '../../../../../../test/mock-app-modules';

import { screen, userEvent } from '@testing-library/react-native';
import { router, useLocalSearchParams } from 'expo-router';
import { openBrowserAsync } from 'expo-web-browser';
import { AccessibilityInfo } from 'react-native';

import PersonScreen from '@/app/(app)/person/[id]/index';

import { createAppDevice, renderInApp } from '../../../../../../test/render-in-app';

jest.mock('expo-web-browser', () => ({ openBrowserAsync: jest.fn(() => Promise.resolve({ type: 'opened' })) }));

type App = Awaited<ReturnType<typeof createAppDevice>>;

/** Shows Ada's page, after `setUp` has added her gifts. */
async function renderPerson(setUp: (people: App['people'], personId: string) => Promise<unknown>) {
  const app = await createAppDevice();
  const id = await app.people.createPerson({ name: 'Ada' });
  await setUp(app.people, id);
  jest.mocked(useLocalSearchParams).mockReturnValue({ id });
  await renderInApp(<PersonScreen />, app);
  return { ...app, id, user: userEvent.setup() };
}

const headers = () => screen.getAllByRole('header').map((header) => header.props.children as unknown);

describe('Gifts on PersonScreen', () => {
  it('prompts for a first idea', async () => {
    const { id, user } = await renderPerson(() => Promise.resolve());

    expect(screen.getByRole('header', { name: 'Gifts' })).toBeOnTheScreen();
    expect(screen.getByText('Spotted a good present?')).toBeOnTheScreen();
    await user.press(screen.getByRole('button', { name: 'Add gift idea' }));

    expect(router.push).toHaveBeenCalledWith(`/person/${id}/gift/new`);
  });

  it('shows ideas, then bought, then given folded away with a count', async () => {
    const { user } = await renderPerson(async (people, personId) => {
      await people.createGift({ personId, title: 'Book', status: 'given' });
      await people.createGift({ personId, title: 'Mug', status: 'given' });
      await people.createGift({ personId, title: 'Pen', status: 'bought' });
      await people.createGift({ personId, title: 'Socks' });
      const other = await people.createPerson({ name: 'Grace' });
      await people.createGift({ personId: other, title: 'Hat' });
    });

    expect(headers()).toEqual(expect.arrayContaining(['Ideas', 'Bought']));
    expect(headers().indexOf('Ideas')).toBeLessThan(headers().indexOf('Bought'));
    expect(screen.queryByText('Hat')).not.toBeOnTheScreen();
    const given = screen.getByRole('button', { name: 'Given (2)' });
    expect(given).toBeCollapsed();
    expect(screen.queryByText('Book')).not.toBeOnTheScreen();

    await user.press(given);

    expect(screen.getByRole('button', { name: 'Given (2)' })).toBeExpanded();
    expect(screen.getByText('Book')).toBeOnTheScreen();
  });

  it('moves a gift from idea to bought to given in one tap each, and says so', async () => {
    const announce = jest.spyOn(AccessibilityInfo, 'announceForAccessibility');
    const { people, id, user } = await renderPerson((repo, personId) => repo.createGift({ personId, title: 'Socks' }));

    await user.press(screen.getByRole('button', { name: 'Mark bought: Socks' }));
    expect(people.giftsFor(id)[0]?.status).toBe('bought');
    expect(announce).toHaveBeenCalledWith('Socks marked bought');

    await user.press(screen.getByRole('button', { name: 'Mark given: Socks' }));
    expect(people.giftsFor(id)[0]?.status).toBe('given');
    expect(announce).toHaveBeenCalledWith('Socks marked given');
    expect(screen.getByRole('button', { name: 'Given (1)' })).toBeOnTheScreen();
  });

  it('can still mark a gift bought after its occasion was deleted', async () => {
    const { people, id, user } = await renderPerson(async (repo, personId) => {
      const occasionId = await repo.createOccasion({ personId, type: 'birthday', month: 12, day: 10 });
      await repo.createGift({ personId, title: 'Socks', occasionId });
      await repo.removeOccasion(occasionId);
    });

    await user.press(screen.getByRole('button', { name: 'Mark bought: Socks' }));

    expect(people.giftsFor(id)[0]?.status).toBe('bought');
  });

  it("says so when the status couldn't be saved", async () => {
    const { device, user } = await renderPerson((repo, personId) => repo.createGift({ personId, title: 'Socks' }));
    jest.spyOn(device.engine, 'update').mockRejectedValueOnce(new Error('disk full'));

    await user.press(screen.getByRole('button', { name: 'Mark bought: Socks' }));

    expect(screen.getByRole('alert')).toHaveTextContent("Couldn't save. Please try again.");
    expect(screen.getByRole('button', { name: 'Mark bought: Socks' })).toBeEnabled();
  });

  it('shows the price and occasion, and opens the gift to edit it', async () => {
    const { people, id, user } = await renderPerson(async (repo, personId) => {
      const occasionId = await repo.createOccasion({ personId, type: 'birthday', month: 12, day: 10 });
      await repo.createGift({ personId, title: 'Pen', price: '£20', occasionId });
    });

    await user.press(screen.getByRole('button', { name: 'Pen, £20 · For Birthday' }));

    expect(router.push).toHaveBeenCalledWith(`/person/${id}/gift/${people.giftsFor(id)[0]?.id}`);
  });

  it('opens the link in the browser, and says so if it fails', async () => {
    const { user } = await renderPerson((repo, personId) =>
      repo.createGift({ personId, title: 'Pen', url: 'https://shop.example/pen' }),
    );

    await user.press(screen.getByRole('button', { name: 'Open link: Pen' }));
    expect(openBrowserAsync).toHaveBeenCalledWith('https://shop.example/pen');
    expect(screen.queryByRole('alert')).not.toBeOnTheScreen();

    jest.mocked(openBrowserAsync).mockRejectedValueOnce(new Error('no browser'));
    await user.press(screen.getByRole('button', { name: 'Open link: Pen' }));
    expect(screen.getByRole('alert')).toHaveTextContent("Couldn't open the link.");
  });
});
