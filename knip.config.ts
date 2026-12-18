import type { KnipConfig } from 'knip';

const config: KnipConfig = {
  entry: [
    // Library modules are public entry points, consumed by screens as they land.
    'src/lib/*/index.ts',
    'src/lib/supabase.ts',
    'src/lib/sync/sqlite-store.ts',
    'test/**/*.ts',
    // Supabase Edge Functions (Deno), deployed with `supabase functions deploy`.
    'supabase/functions/*/index.ts',
    // Claude Code hooks, run by .claude/settings.json rather than imported.
    '.claude/hooks/*.mjs',
  ],
  ignore: [
    // Semgrep rule fixtures: parsed by `semgrep --test`, never imported.
    '.semgrep/tests/**',
  ],
  ignoreDependencies: [
    // Needed for the next milestone (UUIDs); remove once used.
    'expo-crypto',
    // False positive: knip's Expo plugin assumes it; app.config.ts doesn't use updates.
    'expo-updates',
    // Loaded dynamically by the Expo CLI when EXPO_UNSTABLE_MCP_SERVER=1.
    'expo-mcp',
  ],
};

export default config;
