#!/usr/bin/env node
/**
 * Runs `expo <args>` with environment variables fetched from Expo (EAS), so no
 * local .env file is needed. Extra CLI args are forwarded to expo, e.g.
 *   npm start -- --clear
 *   npm run web -- --port 8082
 * Environment defaults to development; override with EAS_ENV=preview.
 * APP_VARIANT defaults to development (see app.config.ts).
 *
 * `--mcp` (consumed here, not passed to expo) enables the Expo MCP server's
 * local tools (screenshots, logs, route sitemap) for AI assistants.
 *
 * Both CLIs are invoked with node directly (no shell), so behaviour is the
 * same on Windows, macOS and Linux. Values are only held in memory.
 *
 * EAS CLI is not a project dependency (expo-doctor advises against it), so it
 * runs through `npm exec` at a pinned version. npm sets npm_execpath for every
 * `npm run` script, which is how this file is meant to be started.
 */
const { spawnSync } = require('node:child_process');
const path = require('node:path');

const EAS_CLI = 'eas-cli@28.2.0';
const environment = process.env.EAS_ENV ?? 'development';
const binOf = (pkg, rel) => path.join(path.dirname(require.resolve(`${pkg}/package.json`)), rel);

const npmCli = process.env.npm_execpath;
if (!npmCli) {
  console.error('Run this through npm, e.g. `npm start`, so EAS CLI can be resolved.');
  process.exit(1);
}

const list = spawnSync(
  process.execPath,
  [
    npmCli,
    'exec',
    '--yes',
    `--package=${EAS_CLI}`,
    '--',
    'eas',
    'env:list',
    '--environment',
    environment,
    '--include-sensitive',
  ],
  { encoding: 'utf8', stdio: ['inherit', 'pipe', 'inherit'] },
);
if (list.status !== 0) {
  console.error('Could not fetch EAS environment variables (see error above). If logged out, run: npx eas login');
  process.exit(list.status ?? 1);
}

const cloudEnv = {};
for (const line of list.stdout.split(/\r?\n/)) {
  const match = /^([A-Z_][A-Z0-9_]*)=(.*)$/.exec(line.trim());
  if (match) cloudEnv[match[1]] = match[2];
}
if (Object.keys(cloudEnv).length === 0) {
  console.error(`No EAS environment variables found for "${environment}".`);
  process.exit(1);
}
console.error(`Loaded ${Object.keys(cloudEnv).join(', ')} from EAS (${environment}).`);

const args = process.argv.slice(2);
const mcp = args.includes('--mcp');
if (mcp) console.error('Expo MCP local capabilities enabled (EXPO_UNSTABLE_MCP_SERVER=1).');

const result = spawnSync(process.execPath, [binOf('expo', 'bin/cli'), ...args.filter((a) => a !== '--mcp')], {
  stdio: 'inherit',
  // EXPO_NO_DOTENV: never read a stray .env file; EAS is the only source.
  // APP_VARIANT: the dev server serves the development build (app.mirel.dev) unless told otherwise.
  env: {
    APP_VARIANT: 'development',
    ...process.env,
    ...cloudEnv,
    EXPO_NO_DOTENV: '1',
    ...(mcp ? { EXPO_UNSTABLE_MCP_SERVER: '1' } : {}),
  },
});
process.exit(result.status ?? 1);
