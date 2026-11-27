import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

/**
 * Test loader for the API.
 *
 * `config.js` reads `PHOTOPRINT_TMP` once at import time, so the server modules
 * have to be imported dynamically after the variable points at a throwaway
 * directory. Every test therefore gets its own scratch space and cannot touch, or
 * be affected by, the real one.
 *
 * @module server/tests/helpers
 */

export async function loadServer() {
  const dir = await mkdtemp(join(tmpdir(), 'photoprint-spec-'));
  process.env.PHOTOPRINT_TMP = dir;
  process.env.PHOTOPRINT_LOG_LEVEL = 'error';

  const modules = {
    dir,
    config: await import('../config.js'),
    errors: await import('../errors.js'),
    scratch: await import('../utils/scratchFiles.js'),
    processor: await import('../services/imageProcessor.js'),
    logger: await import('../utils/logger.js'),
    createApp: (await import('../app.js')).createApp,
  };

  modules.dispose = async () => {
    await rm(dir, { recursive: true, force: true });
  };

  return modules;
}

/** Starts the app on an ephemeral port and returns a fetch bound to it. */
export async function startApi(createApp) {
  const server = createApp().listen(0, '127.0.0.1');
  await new Promise((resolve) => server.once('listening', resolve));
  const { port } = server.address();

  return {
    server,
    url: (path) => `http://127.0.0.1:${port}${path}`,
    request: (path, init) => fetch(`http://127.0.0.1:${port}${path}`, init),
  };
}
