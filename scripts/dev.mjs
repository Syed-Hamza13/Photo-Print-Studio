/**
 * Runs the client dev server and the API server together without adding a
 * process-runner dependency. Usage: npm run dev [-- --no-server]
 *
 * Spawns Node directly rather than shelling out to `npm run`. On Windows npm is
 * `npm.cmd`, and since the CVE-2024-27980 hardening `child_process.spawn` refuses
 * to start a `.cmd` without `shell: true` — which would then need quoting for the
 * workspace arguments. Going straight to each CLI entry point avoids both, and
 * means one Node binary is used for the whole family of processes.
 */
import { spawn } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { dirname, join } from 'node:path';
import process from 'node:process';
import { fileURLToPath } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));
const root = join(here, '..');
const require = createRequire(join(root, 'client', 'package.json'));
/**
 * `vite/bin/vite.js` is not in vite's `exports`, so it cannot be resolved directly.
 * `vite/package.json` is, and it names the real CLI entry.
 */
const viteManifest = require.resolve('vite/package.json');
const viteBin = join(dirname(viteManifest), JSON.parse(readFileSync(viteManifest, 'utf8')).bin.vite);

const skipServer = process.argv.includes('--no-server');

const targets = [
  { name: 'client', command: process.execPath, args: [viteBin], cwd: join(root, 'client') },
];
if (!skipServer) {
  targets.push({
    name: 'server',
    command: process.execPath,
    args: ['--watch', join(root, 'server', 'src', 'server.js')],
    cwd: root,
  });
}

const children = targets.map(({ name, command, args, cwd }) => {
  const child = spawn(command, args, { cwd, stdio: 'inherit', shell: false });
  child.on('exit', (code) => {
    console.log(`\n[${name}] exited with code ${code}`);
    shutdown(code ?? 0);
  });
  child.on('error', (error) => {
    console.error(`[${name}] failed to start: ${error.message}`);
    shutdown(1);
  });
  return child;
});

let stopping = false;
function shutdown(code) {
  if (stopping) return;
  stopping = true;
  for (const child of children) {
    if (child.exitCode === null) child.kill('SIGTERM');
  }
  process.exitCode = code;
}

for (const signal of ['SIGINT', 'SIGTERM']) {
  process.on(signal, () => shutdown(0));
}
