import 'dotenv/config';

// Finds the test database URL and refuses to continue if it is not safe.
// Used by the global setup (once) and the per-file setup (before the app loads).
// `compareWithDev` is only true in the global setup. At that point DATABASE_URL still holds the
// development URL. Test files change DATABASE_URL, so they only run the other checks.
export function getSafeTestDatabaseUrl(compareWithDev = false): string {
  const testUrl = process.env.TEST_DATABASE_URL;

  if (!testUrl) {
    throw new Error('TEST_DATABASE_URL is not set in backend/.env. Tests need their own database.');
  }

  const devUrl = process.env.DATABASE_URL;
  if (compareWithDev && devUrl && devUrl === testUrl) {
    throw new Error(
      'TEST_DATABASE_URL is the same as DATABASE_URL. Tests must never use the development database.',
    );
  }

  const databaseName = new URL(testUrl).pathname.replace(/^\//, '');
  if (!databaseName.endsWith('_test')) {
    throw new Error(
      `The test database name "${databaseName}" must end with "_test", so real data is never deleted.`,
    );
  }

  return testUrl;
}
