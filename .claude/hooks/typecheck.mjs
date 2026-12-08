// Stop hook: typecheck before Claude finishes a turn. On errors, exit 2 blocks
// the stop and feeds the errors back. Skips when already re-running after a
// block (stop_hook_active), so a stubborn error can't loop forever.
import { spawnSync } from 'node:child_process';
import { readFileSync } from 'node:fs';

const input = JSON.parse(readFileSync(0, 'utf8'));
if (input.stop_hook_active) process.exit(0);

const r = spawnSync('npx tsc --noEmit', {
  cwd: input.cwd ?? process.cwd(),
  encoding: 'utf8',
  shell: true,
});
if (r.error) {
  process.stderr.write(`typecheck hook could not run tsc: ${r.error.message}\n`);
  process.exit(1); // non-blocking: shown to the user, not fed to Claude
}
if (r.status !== 0) {
  process.stderr.write(`Typecheck failed:\n${r.stdout}${r.stderr}`);
  process.exit(2);
}
