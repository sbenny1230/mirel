// Stop hook: typecheck before Claude finishes a turn. On errors, exit 2 blocks
// the stop and feeds the errors back. Skips when already re-running after a
// block (stop_hook_active), so a stubborn error can't loop forever.
import { spawnSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import path from 'node:path';

const input = JSON.parse(readFileSync(0, 'utf8'));
if (input.stop_hook_active) process.exit(0);

// Run the project's tsc with node directly (no shell), same on every OS.
const cwd = input.cwd ?? process.cwd();
const tscBin = path.join(cwd, 'node_modules', 'typescript', 'bin', 'tsc');
const r = spawnSync(process.execPath, [tscBin, '--noEmit'], {
  cwd,
  encoding: 'utf8',
});
if (r.error) {
  process.stderr.write(`typecheck hook could not run tsc: ${r.error.message}\n`);
  process.exit(1); // non-blocking: shown to the user, not fed to Claude
}
if (r.status !== 0) {
  process.stderr.write(`Typecheck failed:\n${r.stdout}${r.stderr}`);
  process.exit(2);
}
