import Head from 'expo-router/head';
import { Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { Button } from '@/components/button';
import { ThemedText } from '@/components/themed-text';
import { ThemedView } from '@/components/themed-view';
import { Column, Radius, Spacing } from '@/constants/theme';
import { useAppearance } from '@/hooks/use-appearance';
import { useTheme } from '@/hooks/use-theme';
import { THEME_MODES, type ThemeMode } from '@/lib/appearance';
import { goBack } from '@/lib/navigation';

const LABELS: Record<ThemeMode, { title: string; detail: string }> = {
  system: { title: 'System', detail: 'Match your device' },
  light: { title: 'Light', detail: 'Always light' },
  dark: { title: 'Dark', detail: 'Always dark' },
};

function ModeOption({
  mode,
  checked,
  onSelect,
}: Readonly<{ mode: ThemeMode; checked: boolean; onSelect: () => void }>) {
  const theme = useTheme();
  const { title, detail } = LABELS[mode];
  return (
    <Pressable
      accessibilityRole="radio"
      accessibilityLabel={title}
      accessibilityHint={detail}
      accessibilityState={{ checked }}
      // react-native-web reads aria-checked, not accessibilityState.checked.
      aria-checked={checked}
      onPress={onSelect}
      style={({ pressed }) => [
        styles.option,
        {
          backgroundColor: pressed || checked ? theme.surfaceSelected : theme.surface,
          borderColor: checked ? theme.accentText : theme.border,
          borderWidth: checked ? 2 : 1,
        },
      ]}
    >
      {/* The radio dot: decorative, since the state is announced. */}
      <View
        accessible={false}
        importantForAccessibility="no"
        style={[styles.radio, { borderColor: checked ? theme.accentText : theme.border }]}
      >
        {checked ? <View style={[styles.dot, { backgroundColor: theme.accentText }]} /> : null}
      </View>
      <View style={styles.optionText}>
        <ThemedText>{title}</ThemedText>
        <ThemedText type="small" themeColor="textSecondary">
          {detail}
        </ThemedText>
      </View>
    </Pressable>
  );
}

/** Settings → Appearance: light, dark, or follow the device. */
export default function AppearanceScreen() {
  const { mode, setMode } = useAppearance();
  return (
    <ThemedView style={styles.fill}>
      <Head>
        <title>Appearance · Mirel</title>
      </Head>
      <SafeAreaView style={styles.fill}>
        <ScrollView contentContainerStyle={styles.content}>
          <Button
            label="Back to people"
            variant="secondary"
            onPress={() => {
              goBack('/');
            }}
          />
          <ThemedText type="subtitle" accessibilityRole="header">
            Appearance
          </ThemedText>
          <View style={styles.group}>
            <ThemedText type="smallBold" accessible={false} importantForAccessibility="no">
              Theme
            </ThemedText>
            <View accessibilityRole="radiogroup" accessibilityLabel="Theme" style={styles.options}>
              {THEME_MODES.map((option) => (
                <ModeOption
                  key={option}
                  mode={option}
                  checked={mode === option}
                  onSelect={() => {
                    setMode(option);
                  }}
                />
              ))}
            </View>
            <ThemedText type="small" themeColor="textSecondary">
              Saved on this device only.
            </ThemedText>
          </View>
        </ScrollView>
      </SafeAreaView>
    </ThemedView>
  );
}

const styles = StyleSheet.create({
  fill: { flex: 1 },
  content: { ...Column, gap: Spacing.four, padding: Spacing.four },
  group: { gap: Spacing.two },
  options: { gap: Spacing.two },
  option: {
    minHeight: 56,
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.three,
    paddingHorizontal: Spacing.three,
    paddingVertical: Spacing.two,
    borderRadius: Radius.card,
  },
  optionText: { flex: 1, gap: Spacing.half },
  radio: { width: 22, height: 22, borderRadius: 11, borderWidth: 2, alignItems: 'center', justifyContent: 'center' },
  dot: { width: 10, height: 10, borderRadius: 5 },
});
