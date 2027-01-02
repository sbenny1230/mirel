import { screen, userEvent } from '@testing-library/react-native';

import { AppleSignInButton as WebAppleSignInButton } from '@/components/apple-sign-in-button.tsx';
import { Button } from '@/components/button';
import { Colors } from '@/constants/theme';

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

describe('Button colours', () => {
  it('fills a primary button with the pastel accent', async () => {
    await renderWithProviders(<Button label="Save" onPress={jest.fn()} />);
    expect(screen.getByRole('button', { name: 'Save' })).toHaveStyle({ backgroundColor: Colors.light.accent });
    expect(screen.getByText('Save')).toHaveStyle({ color: Colors.light.onAccent });
  });

  it('outlines a secondary button so its edge is visible', async () => {
    await renderWithProviders(<Button label="Cancel" variant="secondary" onPress={jest.fn()} />);
    expect(screen.getByRole('button', { name: 'Cancel' })).toHaveStyle({
      backgroundColor: Colors.light.surface,
      borderColor: Colors.light.border,
    });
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
