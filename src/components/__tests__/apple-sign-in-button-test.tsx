import { screen, userEvent } from '@testing-library/react-native';

import { AppleSignInButton } from '@/components/apple-sign-in-button';
import { useColorScheme } from '@/hooks/use-color-scheme';

import { renderWithProviders } from '../../../test/render-with-providers';

jest.mock('expo-apple-authentication', () =>
  jest.requireActual<object>('../../../test/expo-apple-authentication-mock'),
);
jest.mock('@/hooks/use-color-scheme', () => ({ useColorScheme: jest.fn(() => 'light') }));

describe('AppleSignInButton on iOS', () => {
  it("uses Apple's black button in light mode and calls onPress", async () => {
    const user = userEvent.setup();
    const onPress = jest.fn();
    await renderWithProviders(<AppleSignInButton onPress={onPress} />);

    expect(screen.getByText('black')).toBeOnTheScreen();
    await user.press(screen.getByRole('button', { name: 'Continue with Apple' }));
    expect(onPress).toHaveBeenCalledTimes(1);
  });

  it("uses Apple's white button in dark mode", async () => {
    jest.mocked(useColorScheme).mockReturnValue('dark');
    await renderWithProviders(<AppleSignInButton onPress={jest.fn()} />);

    expect(screen.getByText('white')).toBeOnTheScreen();
  });

  it('ignores presses while another sign-in runs', async () => {
    const user = userEvent.setup();
    const onPress = jest.fn();
    await renderWithProviders(<AppleSignInButton onPress={onPress} disabled />);

    await user.press(screen.getByRole('button', { name: 'Continue with Apple' }));

    expect(onPress).not.toHaveBeenCalled();
  });

  it('also ignores presses while its own sign-in runs', async () => {
    const user = userEvent.setup();
    const onPress = jest.fn();
    await renderWithProviders(<AppleSignInButton onPress={onPress} disabled busy />);

    await user.press(screen.getByRole('button', { name: 'Continue with Apple' }));

    expect(onPress).not.toHaveBeenCalled();
  });
});
