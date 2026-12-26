import {
  AppleAuthenticationButton,
  AppleAuthenticationButtonStyle,
  AppleAuthenticationButtonType,
} from 'expo-apple-authentication';
import { StyleSheet, View } from 'react-native';

import { useColorScheme } from '@/hooks/use-color-scheme';

import type { AppleSignInButtonProps } from './apple-sign-in-button';

/**
 * Apple's native "Continue with Apple" button, which App Store review
 * expects. Its look is fixed by Apple; only the style (black or white) and
 * corner radius can change. It has no disabled state, so while another
 * sign-in runs, presses are blocked here and the screen's "Signing in"
 * indicator tells screen reader users what's happening.
 */
export function AppleSignInButton({ onPress, disabled = false, busy = false }: Readonly<AppleSignInButtonProps>) {
  const scheme = useColorScheme();
  return (
    <View pointerEvents={disabled ? 'none' : 'auto'} style={disabled && !busy ? styles.dimmed : undefined}>
      <AppleAuthenticationButton
        buttonType={AppleAuthenticationButtonType.CONTINUE}
        buttonStyle={scheme === 'dark' ? AppleAuthenticationButtonStyle.WHITE : AppleAuthenticationButtonStyle.BLACK}
        cornerRadius={12}
        style={styles.button}
        onPress={onPress}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  button: { height: 48 },
  dimmed: { opacity: 0.5 },
});
