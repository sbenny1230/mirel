import { Pressable, StyleSheet } from 'react-native';

import { ThemedText } from '@/components/themed-text';
import { Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';

export interface ButtonProps {
  label: string;
  onPress: () => void;
  /** `primary` is text colour on background colour, inverted, for maximum contrast. */
  variant?: 'primary' | 'secondary';
  disabled?: boolean;
  busy?: boolean;
  /** For screen readers, when `label` alone is unclear. Start it with `label`. */
  accessibilityLabel?: string;
}

/** A full-width button. */
export function Button({
  label,
  onPress,
  variant = 'primary',
  disabled = false,
  busy = false,
  accessibilityLabel = label,
}: Readonly<ButtonProps>) {
  const theme = useTheme();
  const [background, text] =
    variant === 'primary' ? [theme.text, theme.background] : [theme.backgroundSelected, theme.text];
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel}
      accessibilityState={{ disabled, busy }}
      disabled={disabled}
      onPress={onPress}
      style={({ pressed }) => [styles.button, { backgroundColor: background, opacity: pressed ? 0.85 : 1 }]}
    >
      <ThemedText style={[styles.label, { color: text }]}>{label}</ThemedText>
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
