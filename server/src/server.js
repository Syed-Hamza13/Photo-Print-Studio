import { createApp } from './app.js';
import { HOST, PORT } from './config.js';
import { logger } from './utils/logger.js';
import { ensureScratchDir, startScratchSweeper, sweepScratchDir } from './utils/scratchFiles.js';

/**
 * Process entry point.
 *
 * Boot clears anything a previous crash left behind, then keeps clearing on an
 * interval, so the maximum time a photograph can sit on this disk is bounded by
 * configuration rather than by whether the last request finished politely.
 *
 * @module server
 */

async function main() {
  await ensureScratchDir();
  const swept = await sweepScratchDir();
  if (swept) logger.info('scratch sweep on boot', { removed: swept });

  const sweeper = startScratchSweeper();
  const server = createApp().listen(PORT, HOST, () => {
    logger.info('api listening', { host: HOST, port: PORT });
  });

  server.on('error', (error) => {
    logger.error('api failed to start', { code: error?.code ?? 'unknown' });
    process.exitCode = 1;
  });

  let stopping = false;
  function shutdown(signal) {
    if (stopping) return;
    stopping = true;
    logger.info('api stopping', { signal });
    clearInterval(sweeper);
    server.close(() => process.exit(0));
    setTimeout(() => process.exit(0), 5_000).unref();
  }

  for (const signal of ['SIGINT', 'SIGTERM']) process.on(signal, () => shutdown(signal));
}

main().catch((error) => {
  logger.error('api could not start', { message: error?.message?.slice(0, 200) });
  process.exit(1);
});
