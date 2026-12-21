// Creates the first admin from ADMIN_PHONE, ADMIN_NAME and ADMIN_PASSWORD in backend/.env.
// Run it with:  npm run db:seed
// It is safe to run again. It never prints the password.
import 'dotenv/config';
import { prisma } from '../src/config/prisma';
import { parseAdminSettings, SeedError, seedAdmin } from '../src/modules/users/seedAdmin';

async function main() {
  const settings = parseAdminSettings(process.env);
  const result = await seedAdmin(settings);
  console.log(result.message);
  if (result.status !== 'exists') {
    console.log('Now remove ADMIN_PASSWORD from backend/.env.');
  }
}

main()
  .catch((error: unknown) => {
    if (error instanceof SeedError) {
      console.error(error.message);
    } else {
      // Not our message, so print only the type and text, never the settings.
      console.error('The seed failed:', error instanceof Error ? error.message : 'unknown error');
    }
    process.exitCode = 1;
  })
  .finally(() => prisma.$disconnect());
