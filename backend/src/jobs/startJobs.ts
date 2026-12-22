import { logger } from '../config/logger';
import { expireListings } from './expireListings';

const HOUR = 60 * 60 * 1000;

async function runExpiry() {
  try {
    const count = await expireListings();
    if (count > 0) logger.info({ count }, 'Expired listings');
  } catch (err) {
    // A failed run is logged. The next run tries again. The server keeps running.
    logger.error({ err }, 'The expiry job failed');
  }
}

// Runs the expiry job now and then every hour. Not used in tests (they call expireListings).
// Returns a function that stops the timer.
export function startJobs(): () => void {
  if (process.env.NODE_ENV === 'test') return () => undefined;
  void runExpiry();
  const timer = setInterval(() => void runExpiry(), HOUR);
  return () => clearInterval(timer);
}
