import { logger } from '../config/logger';
import { expireListings } from './expireListings';
import { expireRequirements } from './expireRequirements';

const HOUR = 60 * 60 * 1000;

// Each job is run on its own: a failure of one is logged, does not stop the other, and the next
// run tries again. The server keeps running.
async function runOne(name: string, job: () => Promise<number>) {
  try {
    const count = await job();
    if (count > 0) logger.info({ count }, `Expired ${name}`);
  } catch (err) {
    logger.error({ err }, `The ${name} expiry job failed`);
  }
}

export async function runJobs() {
  await Promise.all([
    runOne('listings', () => expireListings()),
    runOne('requirements', () => expireRequirements()),
  ]);
}

// Runs the jobs now and then every hour (ONE timer). Not used in tests (they call the job
// functions). Returns a function that stops the timer.
export function startJobs(): () => void {
  if (process.env.NODE_ENV === 'test') return () => undefined;
  void runJobs();
  const timer = setInterval(() => void runJobs(), HOUR);
  return () => clearInterval(timer);
}
