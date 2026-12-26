import { screen, userEvent } from '@testing-library/react-native';

import { AppleSignInButton as WebAppleSignInButton } from '@/components/apple-sign-in-button.tsx';
import { Button } from '@/components/button';

import { renderWithProviders } from '../../../test/render-with-providers';

describe('Button', () => {
  it('is a named button that calls onPress', async () => {
    const user = userEvent.setup();
    const onPress = jest.fn();
    await renderWithProviders(<Button label="Continue with Google" onPress={onPress} />);

    await user.press(screen.getByRole('button', { name: 'Continue with Google' }));

    expect(onPress).toHaveBeenCalledTimes(1);
  });

  it('announces when it is disabled and busy, and ignores presses', async () => {
    const user = userEvent.setup();
    const onPress = jest.fn();
    await renderWithProviders(<Button label="Continue with Google" onPress={onPress} disabled busy />);

    const button = screen.getByRole('button', { name: 'Continue with Google' });
    expect(button).toBeDisabled();
    expect(button).toBeBusy();
    await user.press(button);
    expect(onPress).not.toHaveBeenCalled();
  });
});

describe('secondary Button', () => {
  it('is still a named, pressable button', async () => {
    const onPress = jest.fn();
    await renderWithProviders(<Button label="Copy code" variant="secondary" onPress={onPress} />);
    await userEvent.setup().press(screen.getByRole('button', { name: 'Copy code' }));
    expect(onPress).toHaveBeenCalledTimes(1);
  });
});

describe('AppleSignInButton on web', () => {
  it('is a "Continue with Apple" button', async () => {
    const user = userEvent.setup();
    const onPress = jest.fn();
    await renderWithProviders(<WebAppleSignInButton onPress={onPress} />);

    await user.press(screen.getByRole('button', { name: 'Continue with Apple' }));

    expect(onPress).toHaveBeenCalledTimes(1);
  });
});
