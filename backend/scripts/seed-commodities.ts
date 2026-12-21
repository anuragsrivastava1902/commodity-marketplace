// Adds the starter units, commodities and their quality details from
// prisma/seed-data/commodities.json. Run it with:  npm run db:seed:commodities
// Safe to run again: rows that exist are skipped and not changed. It deletes nothing.
import 'dotenv/config';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { prisma } from '../src/config/prisma';
import { CommodityDataError } from '../src/modules/commodities/commodityData';
import { seedCommodities } from '../src/modules/commodities/seedCommodities';

const FILE = path.join(__dirname, '../prisma/seed-data/commodities.json');

async function main() {
  const { units, commodities, attributes } = await seedCommodities(
    JSON.parse(readFileSync(FILE, 'utf8')),
  );
  console.log(`Added: ${units} units, ${commodities} commodities, ${attributes} attributes.`);
}

main()
  .catch((error: unknown) => {
    console.error(
      error instanceof CommodityDataError
        ? error.message
        : `The commodity seed failed: ${error instanceof Error ? error.message : 'unknown error'}`,
    );
    process.exitCode = 1;
  })
  .finally(() => prisma.$disconnect());
