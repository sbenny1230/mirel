import type { KnipConfig } from 'knip';

const config: KnipConfig = {
  entry: [
    // Library modules are public entry points, consumed by screens as they land.
    'src/lib/*/index.ts',
    'src/lib/supabase.ts',
    'src/lib/sync/sqlite-store.ts',
    'test/**/*.ts',
  ],
  ignore: [
    // Semgrep rule fixtures: parsed by `semgrep --test`, never imported.
    '.semgrep/tests/**',
  ],
  ignoreDependencies: [
    // Needed for the next milestone (UUIDs, OAuth sign-in); remove once used.
    'expo-crypto',
    'expo-web-browser',
    // False positive: knip's Expo plugin assumes it; app.json doesn't use updates.
    'expo-updates',
    // Loaded via a computed require path in scripts/expo-with-cloud-env.js.
    'eas-cli',
    // Loaded dynamically by the Expo CLI when EXPO_UNSTABLE_MCP_SERVER=1.
    'expo-mcp',
  ],
};

export default config;
