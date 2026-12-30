import { useEffect } from 'react';
import { AccessibilityInfo, Pressable, StyleSheet, View } from 'react-native';

import { ThemedText } from '@/components/themed-text';
import { Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';

export interface Choice<Value extends string> {
  value: Value;
  label: string;
}

export interface ChoiceFieldProps<Value extends string> {
  label: string;
  choices: readonly Choice<Value>[];
  value: Value;
  onChange: (value: Value) => void;
  /** Shown and announced under the choices. */
  error?: string | undefined;
  disabled?: boolean;
}

/** Pick one of a few options. They wrap onto more lines at large text sizes. */
export function ChoiceField<Value extends string>({
  label,
  choices,
  value,
  onChange,
  error,
  disabled = false,
}: Readonly<ChoiceFieldProps<Value>>) {
  const theme = useTheme();

  useEffect(() => {
    if (error) AccessibilityInfo.announceForAccessibility(`${label}: ${error}`);
  }, [label, error]);

  return (
    <View style={styles.field}>
      <ThemedText type="smallBold">{label}</ThemedText>
      <View accessibilityRole="radiogroup" accessibilityLabel={label} style={styles.choices}>
        {choices.map((choice) => {
          const checked = choice.value === value;
          return (
            <Pressable
              key={choice.value}
              accessibilityRole="radio"
              // aria-* rather than accessibilityState: react-native-web only passes these on.
              aria-checked={checked}
              aria-disabled={disabled}
              disabled={disabled}
              onPress={() => {
                onChange(choice.value);
              }}
              style={[
                styles.choice,
                {
                  backgroundColor: checked ? theme.text : theme.backgroundElement,
                  borderColor: checked ? theme.text : theme.textSecondary,
                },
              ]}
            >
              <ThemedText style={{ color: checked ? theme.background : theme.text }}>{choice.label}</ThemedText>
            </Pressable>
          );
        })}
      </View>
      {error ? (
        <ThemedText type="small" themeColor="error">
          {error}
        </ThemedText>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  field: { gap: Spacing.two },
  choices: { flexDirection: 'row', flexWrap: 'wrap', gap: Spacing.two },
  choice: {
    minHeight: 48,
    minWidth: 48,
    borderRadius: 12,
    borderWidth: 1,
    paddingHorizontal: Spacing.three,
    paddingVertical: Spacing.two,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
