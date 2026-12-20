// Safety check for commands that delete data (like db:reset).
// It stops the command when it looks like production or a database on another computer.
import 'dotenv/config';

const url = process.env.DATABASE_URL ?? '';
const host = url ? new URL(url).hostname : '';

if (process.env.NODE_ENV === 'production') {
  console.error('Refusing to run: NODE_ENV is "production". This command deletes all data.');
  process.exit(1);
}

if (!['localhost', '127.0.0.1', '::1', '[::1]'].includes(host)) {
  console.error(`Refusing to run: the database host "${host}" is not on this computer.`);
  process.exit(1);
}
