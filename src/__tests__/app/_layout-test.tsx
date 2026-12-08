import { screen } from '@testing-library/react-native';
import { renderRouter } from 'expo-router/testing-library';

import RootLayout from '@/app/_layout';
import HomeScreen from '@/app/index';

// The root layout needs a real router, so it renders through Expo Router's
// test renderer instead of renderWithProviders.
describe('RootLayout', () => {
  it('renders the home screen inside the root stack', async () => {
    await renderRouter({ _layout: RootLayout, index: HomeScreen });

    expect(screen.getByRole('header', { name: 'Mirel' })).toBeOnTheScreen();
  });
});
