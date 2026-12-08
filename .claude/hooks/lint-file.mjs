// PostToolUse hook: lint + format (Prettier runs through ESLint) only the file
// Claude just edited. Remaining errors go to stderr with exit 2, so Claude sees
// and fixes them. Runs no model, so it costs no tokens.
import { spawnSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import path from 'node:path';

const input = JSON.parse(readFileSync(0, 'utf8'));
const file = input.tool_input?.file_path;
if (!file || !/\.(c|m)?(j|t)sx?$/.test(file)) process.exit(0);

const cwd = input.cwd ?? process.cwd();
const rel = path.relative(cwd, file);
if (rel.startsWith('..') || rel.split(path.sep).includes('node_modules')) process.exit(0);

// Run the project's ESLint with node directly: no shell, so it works the same
// on every OS and paths with spaces stay one argument.
const eslintBin = path.join(cwd, 'node_modules', 'eslint', 'bin', 'eslint.js');
const r = spawnSync(process.execPath, [eslintBin, '--fix', '--no-warn-ignored', rel], {
  cwd,
  encoding: 'utf8',
});
if (r.error) {
  process.stderr.write(`lint hook could not run eslint: ${r.error.message}\n`);
  process.exit(1); // non-blocking: shown to the user, not fed to Claude
}
if (r.status !== 0) {
  process.stderr.write(`ESLint errors in ${rel}:\n${r.stdout}${r.stderr}`);
  process.exit(2);
}
