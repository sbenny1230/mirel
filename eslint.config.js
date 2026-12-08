/* global __dirname -- CommonJS config file, run by Node */
// https://docs.expo.dev/guides/using-eslint/
const { defineConfig } = require('eslint/config');
const expoConfig = require('eslint-config-expo/flat');
const eslintPluginPrettierRecommended = require('eslint-plugin-prettier/recommended');
const tseslint = require('typescript-eslint');
const { fixupPluginRules } = require('@eslint/compat');
const reactNativeA11y = require('eslint-plugin-react-native-a11y');
const sonarjs = require('eslint-plugin-sonarjs');

module.exports = defineConfig([
  expoConfig,
  eslintPluginPrettierRecommended,
  // Bug patterns, cognitive complexity, duplicated branches, code smells.
  sonarjs.configs.recommended,
  {
    // Accessibility props on React Native elements: valid roles, states,
    // values, live regions, and no nested touchables. `all` covers iOS and
    // Android, since Mirel ships on both. The plugin predates ESLint 9 flat
    // config, so @eslint/compat adapts its rules.
    files: ['**/*.jsx', '**/*.tsx'],
    plugins: { 'react-native-a11y': fixupPluginRules(reactNativeA11y) },
    rules: {
      ...reactNativeA11y.configs.all.rules,
      // Requires a hint on every element with a label. Hints are optional in
      // WCAG and Apple/Android guidance, and screen readers read them after
      // every label, so forcing them adds noise. Add hints where an action's
      // result isn't obvious from its label.
      'react-native-a11y/has-accessibility-hint': 'off',
    },
  },
  {
    // .semgrep/tests holds deliberately insecure fixtures for Semgrep's own tests.
    ignores: ['dist/*', 'coverage/*', '.expo/*', 'expo-env.d.ts', '.semgrep/tests/*'],
  },
  {
    // Type-aware rules: the sync/crypto code is heavily async, and a dropped
    // promise there means silently lost writes.
    files: ['**/*.ts', '**/*.tsx'],
    languageOptions: {
      parser: tseslint.parser,
      parserOptions: { projectService: true, tsconfigRootDir: __dirname },
    },
    plugins: { '@typescript-eslint': tseslint.plugin },
    rules: {
      '@typescript-eslint/no-floating-promises': 'error',
      '@typescript-eslint/no-misused-promises': 'error',
      '@typescript-eslint/await-thenable': 'error',
      '@typescript-eslint/switch-exhaustiveness-check': 'error',
      '@typescript-eslint/consistent-type-imports': ['error', { fixStyle: 'inline-type-imports' }],
      '@typescript-eslint/no-explicit-any': 'error',
      '@typescript-eslint/ban-ts-comment': 'error',
      eqeqeq: ['error', 'always', { null: 'ignore' }],
      'no-console': ['warn', { allow: ['warn', 'error'] }],
      // Duplicates @typescript-eslint/no-unused-vars from eslint-config-expo,
      // which allows the `const { id: _id, ...rest }` omit pattern we use.
      'sonarjs/no-unused-vars': 'off',
    },
  },
]);
