import { Pressable, StyleSheet } from 'react-native';

import { ThemedText } from '@/components/themed-text';
import { Radius, Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';

export interface ButtonProps {
  label: string;
  onPress: () => void;
  /** `primary` is the palette's pastel accent; `secondary` a soft surface with a border. */
  variant?: 'primary' | 'secondary';
  disabled?: boolean;
  busy?: boolean;
  /** For screen readers, when `label` alone is unclear. Start it with `label`. */
  accessibilityLabel?: string;
}

function opacityFor(disabled: boolean, pressed: boolean) {
  if (disabled) return 0.6;
  return pressed ? 0.85 : 1;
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
  const [background, text, border] =
    variant === 'primary' ? [theme.accent, theme.onAccent, theme.accent] : [theme.surface, theme.text, theme.border];
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel}
      accessibilityState={{ disabled, busy }}
      disabled={disabled}
      onPress={onPress}
      style={({ pressed }) => [
        styles.button,
        { backgroundColor: background, borderColor: border, opacity: opacityFor(disabled, pressed) },
      ]}
    >
      <ThemedText style={[styles.label, { color: text }]}>{label}</ThemedText>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  // minHeight, not height, so larger text sizes grow the button instead of clipping.
  button: {
    minHeight: 48,
    borderRadius: Radius.pill,
    borderWidth: 1,
    paddingHorizontal: Spacing.four,
    paddingVertical: Spacing.two,
    alignItems: 'center',
    justifyContent: 'center',
  },
  label: { fontWeight: 600, textAlign: 'center' },
});
