import app from './app';
import { env } from './config/env';
import { logger } from './config/logger';
import { prisma } from './config/prisma';
import { startJobs } from './jobs/startJobs';

async function start() {
  // Stop early, with a clear message, if the database cannot be reached.
  try {
    await prisma.$queryRaw`SELECT 1`;
    logger.info('Database connection OK');
  } catch (err) {
    logger.fatal({ err }, 'Cannot connect to the database. Check DATABASE_URL in backend/.env');
    process.exit(1);
  }

  const server = app.listen(env.PORT, () => {
    logger.info(`Server listening on http://localhost:${env.PORT}`);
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
