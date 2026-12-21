// Adds the places of prisma/seed-data/locations.json to the database.
// Run it with:  npm run db:seed:locations
// Safe to run again: places that exist are skipped and not changed. It deletes nothing.
import 'dotenv/config';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { prisma } from '../src/config/prisma';
import { LocationTreeError } from '../src/modules/locations/locationTree';
import { seedLocations } from '../src/modules/locations/seedLocations';

const FILE = path.join(__dirname, '../prisma/seed-data/locations.json');

async function main() {
  const tree: unknown = JSON.parse(readFileSync(FILE, 'utf8'));
  const { added, skipped } = await seedLocations(tree);
  console.log(`Places: ${added} added, ${skipped} already there.`);
}

main()
  .catch((error: unknown) => {
    console.error(
      error instanceof LocationTreeError
        ? error.message
        : `The location seed failed: ${error instanceof Error ? error.message : 'unknown error'}`,
    );
    process.exitCode = 1;
  })
  .finally(() => prisma.$disconnect());
