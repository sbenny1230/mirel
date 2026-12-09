import { screen, userEvent } from '@testing-library/react-native';
import { renderRouter } from 'expo-router/testing-library';

import RootLayout from '@/app/_layout';
import HomeScreen from '@/app/index';

// The root layout needs a real router, so it renders through Expo Router's
// test renderer instead of renderWithProviders. ObserveRoot.wrap returns a
// component type the router's stubs don't accept, so render it from a plain
// function component.
const Layout = () => <RootLayout />;

describe('RootLayout', () => {
  it('renders the home screen inside the root stack', async () => {
    await renderRouter({ _layout: Layout, index: HomeScreen });

    expect(screen.getByRole('header', { name: 'Mirel' })).toBeOnTheScreen();
  });

  describe('when a screen crashes', () => {
    let shouldThrow = true;
    function FlakyScreen() {
      if (shouldThrow) throw new Error('render failed');
      return null;
    }

    beforeEach(() => {
      shouldThrow = true;
      // React logs caught render errors; keep the test output readable.
      jest.spyOn(console, 'error').mockImplementation(() => undefined);
    });

    afterEach(() => {
      jest.restoreAllMocks();
    });

    it('shows the retry screen, and recovers on retry', async () => {
      const user = userEvent.setup();
      await renderRouter({ _layout: Layout, index: FlakyScreen });

      expect(screen.getByRole('header', { name: 'Something went wrong' })).toBeOnTheScreen();

      shouldThrow = false;
      await user.press(screen.getByRole('button', { name: 'Try again' }));

      expect(screen.queryByRole('header', { name: 'Something went wrong' })).not.toBeOnTheScreen();
    });
  });
});
