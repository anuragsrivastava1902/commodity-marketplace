import app from './app';
import { env } from './config/env';
import { logger } from './config/logger';
import { prisma } from './config/prisma';
import { startJobs } from './jobs/startJobs';
import { retry } from './utils/retry';

const DB_CONNECT_ATTEMPTS = 5;
const DB_CONNECT_DELAY_MS = 3000;

async function start() {
  // A database in the cloud can be asleep and need a few seconds to wake up, so we try a
  // few times. If it still cannot be reached, stop with a clear message (never loop forever).
  try {
    await retry(() => prisma.$queryRaw`SELECT 1`, {
      attempts: DB_CONNECT_ATTEMPTS,
      delayMs: DB_CONNECT_DELAY_MS,
      onRetry: (_err, attempt) =>
        logger.warn(
          `Database not reachable yet (try ${attempt} of ${DB_CONNECT_ATTEMPTS}). Trying again in ${DB_CONNECT_DELAY_MS / 1000} seconds.`,
        ),
    });
    logger.info('Database connection OK');
  } catch (err) {
    logger.fatal({ err }, 'Cannot connect to the database. Check DATABASE_URL.');
    process.exit(1);
  }

  const server = app.listen(env.PORT, () => {
    logger.info(`Server listening on port ${env.PORT}`);
  });

  const stopJobs = startJobs();

  // Close the server and the database connection cleanly (Ctrl+C or stop).
  const shutdown = (signal: string) => {
    logger.info(`${signal} received, shutting down`);
    stopJobs();
    server.close(async () => {
      await prisma.$disconnect();
      process.exit(0);
    });
  };
  process.on('SIGINT', () => shutdown('SIGINT'));
  process.on('SIGTERM', () => shutdown('SIGTERM'));
}

void start();
