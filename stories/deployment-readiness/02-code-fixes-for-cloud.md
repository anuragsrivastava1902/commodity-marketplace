# DR-02 — Small code fixes for the cloud

**Status:** Done (waiting for review). Not pushed yet.
**Depends on:** DR-01 (assessment approved by the owner)

## Objective

Make the API ready for a cloud database and for a later move to an own domain. Local development must work exactly as before.

## What changed

| #   | Change                                                                                                                                                                                | Where                                           |
| --- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------- |
| 1   | `CORS_ORIGIN` can hold several website addresses, separated by commas. Each is checked at start (no path, no star). A slash at the end is removed. Only listed addresses are allowed. | `src/config/corsOrigins.ts`, `env.ts`, `app.ts` |
| 2   | At start, the API tries the database up to 5 times, 3 seconds apart, then stops with a clear message. It never loops forever.                                                         | `src/utils/retry.ts`, `server.ts`               |
| 3   | New optional `MIGRATE_DATABASE_URL`. Prisma commands (`db:deploy`, `db:check`) use it when set, else `DATABASE_URL`. The running app never reads it.                                  | `prisma.config.ts`, `.env.example`              |
| 4   | The start message no longer says `localhost`.                                                                                                                                         | `server.ts`                                     |

## Tests

- New unit tests for the address list and for the retry helper.
- New API test: two addresses are both allowed, a third is not.
- Real check on a throw-away local database (dropped afterwards): the server was running, all its database connections were cut, and the next requests still worked (no crash, no 500).
- Real check: with an unreachable database, the server tried 5 times over about 13 seconds and stopped with a clear message.
- Real check: `db:check` worked with a wrong `DATABASE_URL` when `MIGRATE_DATABASE_URL` was right.

## Not covered

The real Neon "wake up from sleep" time is not tested yet. We can only measure it on Neon (a later step).

## Rollback

Revert the commit. No database change, no new package.
