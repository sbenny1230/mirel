import { useState } from 'react';
import { Pressable, StyleSheet, TextInput, View, type TextInputProps } from 'react-native';

import { ThemedText } from '@/components/themed-text';
import { Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';

export interface SecretFieldProps extends Pick<TextInputProps, 'autoComplete' | 'autoFocus' | 'onSubmitEditing'> {
  label: string;
  value: string;
  onChangeText: (value: string) => void;
  /** Start hidden with a show/hide button (passphrases), or always visible (recovery codes). */
  hideable?: boolean;
  disabled?: boolean;
}

/** A labelled field for a passphrase or code. Not autocorrected or capitalised. */
export function SecretField({
  label,
  value,
  onChangeText,
  hideable = true,
  disabled = false,
  ...input
}: Readonly<SecretFieldProps>) {
  const theme = useTheme();
  const [shown, setShown] = useState(false);
  return (
    <View style={styles.field}>
      <ThemedText type="smallBold">{label}</ThemedText>
      <View style={styles.row}>
        <TextInput
          accessibilityLabel={label}
          value={value}
          onChangeText={onChangeText}
          editable={!disabled}
          secureTextEntry={hideable && !shown}
          autoCapitalize={hideable ? 'none' : 'characters'}
          autoCorrect={false}
          spellCheck={false}
          style={[
            styles.input,
            { color: theme.text, backgroundColor: theme.backgroundElement, borderColor: theme.textSecondary },
          ]}
          {...input}
        />
        {hideable && (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={`${shown ? 'Hide' : 'Show'} ${label.toLowerCase()}`}
            onPress={() => {
              setShown(!shown);
            }}
            style={styles.toggle}
          >
            <ThemedText type="smallBold">{shown ? 'Hide' : 'Show'}</ThemedText>
          </Pressable>
        )}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  field: { gap: Spacing.two },
  row: { flexDirection: 'row', alignItems: 'center', gap: Spacing.two },
  input: {
    flex: 1,
    minWidth: 0,
    minHeight: 48,
    borderWidth: 1,
    borderRadius: 12,
    paddingHorizontal: Spacing.three,
    paddingVertical: Spacing.two,
    fontSize: 16,
  },
  toggle: { minWidth: 48, minHeight: 48, alignItems: 'center', justifyContent: 'center' },
});
