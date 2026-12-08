import { screen, userEvent } from '@testing-library/react-native';
import { renderRouter } from 'expo-router/testing-library';

import RootLayout from '@/app/_layout';

// ObserveRoot.wrap returns a component type the router's test stubs don't
// accept directly, so render it from a plain function component.
const Layout = () => <RootLayout />;

let shouldThrow = true;
function FlakyScreen() {
  if (shouldThrow) throw new Error('render failed');
  return null;
}

describe('RootLayout error boundary', () => {
  beforeEach(() => {
    shouldThrow = true;
    // React logs caught render errors; keep the test output readable.
    jest.spyOn(console, 'error').mockImplementation(() => undefined);
  });

  afterEach(() => {
    jest.restoreAllMocks();
  });

  it('shows the retry screen when a screen crashes, and recovers on retry', async () => {
    const user = userEvent.setup();
    await renderRouter({ _layout: Layout, index: FlakyScreen });

    expect(screen.getByRole('header', { name: 'Something went wrong' })).toBeOnTheScreen();

    shouldThrow = false;
    await user.press(screen.getByRole('button', { name: 'Try again' }));

    expect(screen.queryByRole('header', { name: 'Something went wrong' })).not.toBeOnTheScreen();
  });
});
