/* global __dirname -- CommonJS config file, run by Node */
// https://docs.expo.dev/guides/using-eslint/
const { defineConfig } = require('eslint/config');
const expoConfig = require('eslint-config-expo/flat');
const eslintPluginPrettierRecommended = require('eslint-plugin-prettier/recommended');
const tseslint = require('typescript-eslint');
const { fixupPluginRules } = require('@eslint/compat');
const reactNativeA11y = require('eslint-plugin-react-native-a11y');
const sonarjs = require('eslint-plugin-sonarjs');
const jest = require('eslint-plugin-jest');
const testingLibrary = require('eslint-plugin-testing-library');

const TS_FILES = ['**/*.ts', '**/*.tsx'];
const TEST_FILES = ['**/__tests__/**/*.{ts,tsx}', 'test/**/*.{ts,tsx}'];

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
  // Type-aware rules: the sync/crypto code is heavily async, and a dropped
  // promise there means silently lost writes. strictTypeChecked includes
  // no-floating-promises, no-misused-promises, await-thenable, no-explicit-any
  // and ban-ts-comment, plus unsafe-any, unnecessary-condition and more.
  ...[...tseslint.configs.strictTypeChecked, ...tseslint.configs.stylisticTypeChecked].map((config) => ({
    ...config,
    files: TS_FILES,
  })),
  {
    files: TS_FILES,
    languageOptions: {
      parser: tseslint.parser,
      parserOptions: { projectService: true, tsconfigRootDir: __dirname },
    },
    rules: {
      '@typescript-eslint/switch-exhaustiveness-check': 'error',
      '@typescript-eslint/consistent-type-imports': ['error', { fixStyle: 'inline-type-imports' }],
      '@typescript-eslint/restrict-template-expressions': ['error', { allowNumber: true }],
      // Async interface implementations (stores, transports) that don't await
      // are intended. no-floating-promises and no-misused-promises cover the
      // real risk.
      '@typescript-eslint/require-await': 'off',
      eqeqeq: ['error', 'always', { null: 'ignore' }],
      'no-console': ['warn', { allow: ['warn', 'error'] }],
      // Duplicates @typescript-eslint/no-unused-vars from eslint-config-expo,
      // which allows the `const { id: _id, ...rest }` omit pattern we use.
      'sonarjs/no-unused-vars': 'off',
    },
  },
  {
    // noUncheckedIndexedAccess makes every typed-array read `T | undefined`.
    // In encoding.ts's byte loops the loop bounds guard each index, so `!` is
    // the reviewed opt-out, and a check per byte would slow crypto down. In
    // tests, a wrong `!` fails the test, which is what we want.
    files: ['src/lib/crypto/encoding.ts', ...TEST_FILES],
    rules: { '@typescript-eslint/no-non-null-assertion': 'off' },
  },
  {
    // Jest: focused/disabled tests, missing assertions, wrong matchers.
    // Testing Library: query the way users and screen readers do (AGENTS.md).
    files: TEST_FILES,
    ...jest.configs['flat/recommended'],
    ...jest.configs['flat/style'],
    plugins: { jest, 'testing-library': testingLibrary },
    settings: { 'testing-library/custom-renders': ['renderWithProviders'] },
    rules: {
      ...jest.configs['flat/recommended'].rules,
      ...jest.configs['flat/style'].rules,
      ...testingLibrary.configs['flat/react'].rules,
      'jest/prefer-hooks-on-top': 'error',
      'no-restricted-syntax': [
        'error',
        {
          selector: 'CallExpression[callee.property.name=/^(get|getAll|query|queryAll|find|findAll)ByTestId$/]',
          message:
            'Query by role and name instead (AGENTS.md > Testing). If the control has no role or name, fix the component.',
        },
      ],
    },
  },
]);
