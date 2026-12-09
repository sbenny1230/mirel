import { screen, userEvent } from '@testing-library/react-native';
import { AccessibilityInfo } from 'react-native';

import { ErrorScreen } from '@/components/error-screen';

import { renderWithProviders } from '../../../test/render-with-providers';

describe('ErrorScreen', () => {
  it('explains what happened under a heading', async () => {
    await renderWithProviders(<ErrorScreen onRetry={jest.fn()} />);

    expect(screen.getByRole('header', { name: 'Something went wrong' })).toBeOnTheScreen();
    expect(screen.getByText(/Your data is safe/)).toBeOnTheScreen();
  });

  it('announces the error to screen readers', async () => {
    const announce = jest.spyOn(AccessibilityInfo, 'announceForAccessibility');

    await renderWithProviders(<ErrorScreen onRetry={jest.fn()} />);

    expect(announce).toHaveBeenCalledWith(expect.stringContaining('Something went wrong'));
    announce.mockRestore();
  });

  it('retries when the user presses Try again', async () => {
    const user = userEvent.setup();
    const onRetry = jest.fn();
    await renderWithProviders(<ErrorScreen onRetry={onRetry} />);

    await user.press(screen.getByRole('button', { name: 'Try again' }));

    expect(onRetry).toHaveBeenCalledTimes(1);
  });
});
