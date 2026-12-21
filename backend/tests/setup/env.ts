import { getSafeTestDatabaseUrl } from './testDatabase';

// Runs first in every test file, before the app is loaded.
// The app reads DATABASE_URL, so we point it to the test database here.
process.env.DATABASE_URL = getSafeTestDatabaseUrl();

// Fixed, fake values for tests. A real .env value must never be used here.
process.env.JWT_SECRET = 'test-secret-test-secret-test-secret-123';
process.env.JWT_EXPIRES_IN = '7d';
// Low number so password hashing is fast in tests.
process.env.BCRYPT_ROUNDS = '4';
// Off in tests, so the many logins in the tests are not blocked.
// The rate limit tests turn it on for themselves.
process.env.RATE_LIMIT_ENABLED = 'false';
