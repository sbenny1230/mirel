import { Pressable, StyleSheet } from 'react-native';

import { ThemedText } from '@/components/themed-text';
import { Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';

export interface SignInButtonProps {
  label: string;
  onPress: () => void;
  disabled?: boolean;
  busy?: boolean;
}

/** A full-width primary button: text colour on background colour, inverted, for maximum contrast. */
export function SignInButton({ label, onPress, disabled = false, busy = false }: Readonly<SignInButtonProps>) {
  const theme = useTheme();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityState={{ disabled, busy }}
      disabled={disabled}
      onPress={onPress}
      style={({ pressed }) => [styles.button, { backgroundColor: theme.text, opacity: pressed ? 0.85 : 1 }]}
    >
      <ThemedText style={[styles.label, { color: theme.background }]}>{label}</ThemedText>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  // minHeight, not height, so larger text sizes grow the button instead of clipping.
  button: {
    minHeight: 48,
    borderRadius: 12,
    paddingHorizontal: Spacing.four,
    paddingVertical: Spacing.two,
    alignItems: 'center',
    justifyContent: 'center',
  },
  label: { fontWeight: 600, textAlign: 'center' },
});
