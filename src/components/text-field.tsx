import { useEffect, type Ref } from 'react';
import {
  AccessibilityInfo,
  StyleSheet,
  TextInput,
  View,
  type TextInputInstance,
  type TextInputProps,
} from 'react-native';

import { ThemedText } from '@/components/themed-text';
import { Radius, Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';

export interface TextFieldProps extends Pick<
  TextInputProps,
  | 'autoCapitalize'
  | 'autoFocus'
  | 'returnKeyType'
  | 'onSubmitEditing'
  | 'submitBehavior'
  | 'maxLength'
  | 'multiline'
  | 'keyboardType'
> {
  label: string;
  ref?: Ref<TextInputInstance>;
  value: string;
  onChangeText: (value: string) => void;
  /** Shown and announced under the field. */
  error?: string | undefined;
  /** What to type, shown under the label and read out with the field. */
  help?: string;
  required?: boolean;
  disabled?: boolean;
}

/** A labelled text field with an inline, announced error. */
export function TextField({
  label,
  ref,
  value,
  onChangeText,
  error,
  help,
  required = false,
  disabled = false,
  ...input
}: Readonly<TextFieldProps>) {
  const theme = useTheme();

  // Screen readers don't notice new text appearing under a field; say it.
  useEffect(() => {
    if (error) AccessibilityInfo.announceForAccessibility(`${label}: ${error}`);
  }, [label, error]);

  return (
    <View style={styles.field}>
      <ThemedText type="smallBold">
        {label}
        {required ? '' : ' (optional)'}
      </ThemedText>
      {help ? (
        <ThemedText type="small" themeColor="textSecondary">
          {help}
        </ThemedText>
      ) : null}
      <TextInput
        ref={ref}
        accessibilityLabel={label}
        accessibilityHint={error ?? help ?? (required ? 'Required' : undefined)}
        value={value}
        onChangeText={onChangeText}
        editable={!disabled}
        autoComplete="off"
        autoCorrect={false}
        style={[
          styles.input,
          input.multiline && styles.multiline,
          {
            color: theme.text,
            backgroundColor: theme.surface,
            borderColor: error ? theme.error : theme.border,
            borderWidth: error ? 2 : 1,
          },
        ]}
        {...input}
      />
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
  input: {
    minHeight: 48,
    borderRadius: Radius.control,
    paddingHorizontal: Spacing.three,
    paddingVertical: Spacing.two,
    fontSize: 16,
  },
  multiline: { minHeight: 120, textAlignVertical: 'top' },
});
