import { screen } from '@testing-library/react-native';

import HomeScreen from '@/app/(app)/index';

import { renderWithProviders } from '../../../../test/render-with-providers';

// Screen tests live outside src/app: Expo Router treats every file there as a route.
describe('HomeScreen', () => {
  it('shows the app name as the screen heading', async () => {
    await renderWithProviders(<HomeScreen />);

    expect(screen.getByRole('header', { name: 'Mirel' })).toBeOnTheScreen();
  });

  it('shows the tagline', async () => {
    await renderWithProviders(<HomeScreen />);

    expect(screen.getByText('Be intentional with the people you love.')).toBeOnTheScreen();
  });
});
