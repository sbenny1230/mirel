import { Pressable, Text, type PressableProps } from 'react-native';

/**
 * Stand-in for expo-apple-authentication in UI tests. Apple's button is a
 * native view; this one shows the style it was given and, like the real
 * button for screen readers, is a button named "Continue with Apple".
 * Use with: jest.mock('expo-apple-authentication', () => jest.requireActual('<path>/test/expo-apple-authentication-mock'))
 */
export const AppleAuthenticationButtonType = { CONTINUE: 'continue' };
export const AppleAuthenticationButtonStyle = { WHITE: 'white', BLACK: 'black' };
export const AppleAuthenticationScope = { FULL_NAME: 0, EMAIL: 1 };
export const isAvailableAsync = jest.fn(() => Promise.resolve(true));
export const signInAsync = jest.fn();

export function AppleAuthenticationButton({
  buttonStyle,
  onPress,
}: Readonly<{
  buttonStyle: string;
  onPress: PressableProps['onPress'];
}>) {
  return (
    <Pressable accessibilityRole="button" accessibilityLabel="Continue with Apple" onPress={onPress}>
      <Text>{buttonStyle}</Text>
    </Pressable>
  );
}
