// Adds 26 demo users with Indian names to the DEVELOPMENT database, so lists, search and
// pages have something to show. Run it with:  npm run db:seed:demo
// Safe to run again: a phone that already exists is skipped. It never changes or deletes anything.
// All demo users share one fake password (below). It is only for local testing.
import 'dotenv/config';
import { prisma } from '../src/config/prisma';
import { hashPassword } from '../src/modules/auth/password';

const DEMO_PASSWORD = 'Demo@1234';

// [name, phone, isActive]. The phones start with 90000 so they are easy to spot and delete.
const DEMO_USERS: Array<[string, string, boolean]> = [
  ['Ramesh Kumar', '9000000001', true],
  ['Suresh Patel', '9000000002', true],
  ['Mahesh Yadav', '9000000003', true],
  ['Sunita Devi', '9000000004', true],
  ['Anita Sharma', '9000000005', true],
  ['Rajesh Verma', '9000000006', true],
  ['Geeta Kumari', '9000000007', true],
  ['Mohan Lal Meena', '9000000008', true],
  ['Kavita Joshi', '9000000009', true],
  ['Vikram Singh Rathore', '9000000010', true],
  ['Lakshmi Narayanan', '9000000011', true],
  ['Harpreet Singh', '9000000012', true],
  ['Priya Nair', '9000000013', true],
  ['Dinesh Chaudhary', '9000000014', true],
  ['Savitri Bai', '9000000015', true],
  ['Amit Tiwari', '9000000016', true],
  ['Ramesh Chandra Gupta', '9000000017', false],
  ['Neha Agarwal', '9000000018', true],
  ['Bhupendra Choudhary', '9000000019', true],
  ['Pooja Mishra', '9000000020', true],
  ['Gopal Krishna Reddy', '9000000021', true],
  ['Shanti Devi', '9000000022', true],
  ['Sanjay Pandey', '9000000023', false],
  ['रमेश कुमार सैनी', '9000000024', true],
  ['सुनीता यादव', '9000000025', true],
  ['किशन लाल जाट', '9000000026', true],
];

async function main() {
  const host = new URL(process.env.DATABASE_URL ?? 'postgresql://x@invalid/x').hostname;
  if (process.env.NODE_ENV === 'production' || !['localhost', '127.0.0.1', '::1'].includes(host)) {
    throw new Error(
      'Refusing to run: this adds fake users. Use it only on a local development database.',
    );
  }

  const passwordHash = await hashPassword(DEMO_PASSWORD);
  let created = 0;
  for (const [name, phone, isActive] of DEMO_USERS) {
    const exists = await prisma.user.findUnique({ where: { phone } });
    if (exists) continue;
    await prisma.user.create({ data: { name, phone, passwordHash, isActive } });
    created += 1;
  }
  console.log(`Demo users: ${created} added, ${DEMO_USERS.length - created} already there.`);
}

main()
  .catch((error: unknown) => {
    console.error(error instanceof Error ? error.message : 'The demo seed failed');
    process.exitCode = 1;
  })
  .finally(() => prisma.$disconnect());
