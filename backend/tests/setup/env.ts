import { getSafeTestDatabaseUrl } from './testDatabase';

// Runs first in every test file, before the app is loaded.
// The app reads DATABASE_URL, so we point it to the test database here.
process.env.DATABASE_URL = getSafeTestDatabaseUrl();
