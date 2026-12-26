# Neon database setup — click by click

Written in simple English. **You** do the clicks. **I** never see your passwords or database addresses.

**Goal:** a new, empty PostgreSQL database on Neon (Singapore), with all tables built, the places and commodities added, and one admin user. Your PC database is not touched.

**Time:** about 30 minutes.

> Neon changes its screens now and then. If a button has a different name, look for the nearest one and tell me what you see. Do not guess with passwords.

---

## What we checked on Neon's own pages (23 Dec 2026)

| Item                  | Free plan                                                                        |
| --------------------- | -------------------------------------------------------------------------------- |
| Storage               | 1 GB per project                                                                 |
| Compute time          | 100 hours per month per project                                                  |
| Data out              | 5 GB per month per project                                                       |
| Sleep                 | After 5 minutes without use. Cannot be turned off on free.                       |
| Recovery              | Can go back up to 6 hours (not days). 1 manual snapshot. No scheduled snapshots. |
| Region                | Singapore (`aws-ap-southeast-1`) is available. **Cannot be changed later.**      |
| If a limit is reached | Compute is paused until next month, or you upgrade. Data is **not** deleted.     |

This is why we make our own backups (a later step). 6 hours of recovery is not enough for real businesses.

Neon's pages did not say which PostgreSQL versions you can choose. Our tests run on **PostgreSQL 16**. **Choose 16 if the list has it.** If not, choose the nearest and tell me which.

---

## Words you will meet

- **Project:** your database box on Neon. We make one.
- **Pooled address:** the database address whose host name has `-pooler` in it. Good for the running app.
- **Direct address:** the same without `-pooler`. Needed to build or change tables (migrations).
- **Secret:** anything with a password inside. The two addresses are secrets. Keep them only in your **password manager**. Never in WhatsApp, GitHub, or this chat.

---

## Part A — Create the project

> **What really happened on 23 Dec 2026:** Neon's new sign-up flow made a project for us by itself (named `my-neon-project`, branch `production`) and showed a screen with command-line tools. We **did not** run those commands. We clicked **Just give me the connection strings** and checked the region in the address (`ap-southeast-1` = Singapore). The database is **PostgreSQL 18.7**. Everywhere below, "branch `main`" means branch `production` for us. If your screen shows a **Create project** button, use the steps below.

1. Open Neon and sign up (GitHub login or email). Confirm your email if asked.
2. Click **Create project** (or **New project**).
3. Fill in:
   - **Project name:** `commodity-marketplace-beta`
   - **Postgres version:** 16 (see above)
   - **Region:** **Asia Pacific (Singapore)**. Look carefully. Do **not** leave the default. It is often a US region.
4. Leave everything else as it is. If it offers extras (Auth, Data API, and so on), **leave them off**. We do not use them.
5. Click **Create**.

**You should see:** a dashboard for your project, with a branch called `main` and a database called `neondb`.
**If you see a payment or card request:** stop and tell me. The free plan needs no card.

---

## Part B — Copy the two addresses (secrets)

1. In the Neon Console, click **Connect** (near the top).
2. You will see a **Connection pooling** switch.
   - **Switch ON** → the address has `-pooler` in the host. This is the **pooled** address.
   - **Switch OFF** → no `-pooler`. This is the **direct** address.
3. Copy each one into your **password manager** with a clear label:
   - `NEON pooled` (with `-pooler`)
   - `NEON direct` (without `-pooler`)
4. Both start with `postgresql://`, and both end with something like `?sslmode=require`. Keep the whole text.

**Check without showing the password.** The host is the part between `@` and the next `/`. Both should end with `.ap-southeast-1.aws.neon.tech` (that proves **Singapore**). Only one of the two has `-pooler`.

**Do not paste either address in this chat.**

---

## Part C — Put them in a private file on your PC

We use a file that Git ignores (checked: `backend/.env.neon` is ignored). It is used **only** for Neon commands, so your normal `backend/.env` (your PC database) stays as it is.

1. In a **new** terminal window, run:

```bash
cd ~/lab/Commodity-marketplace-project/backend
```

2. Create the file and lock it so only you can read it:

```bash
touch .env.neon && chmod 600 .env.neon
```

3. Open `backend/.env.neon` in your editor and write exactly these lines. Paste your two addresses from the password manager. Use quotes around each address.

```
DATABASE_URL="PASTE THE POOLED ADDRESS HERE"
MIGRATE_DATABASE_URL="PASTE THE DIRECT ADDRESS HERE"
```

4. Save. Make sure the file is **not** open in a shared screen.

---

## Part D — Safety check: are we pointing at Neon, not at my PC?

Run this. It prints **only the host names** (no passwords):

```bash
set -a; . ./.env.neon; set +a; echo "app:     $(echo "$DATABASE_URL" | sed 's/.*@//; s/[/?].*//')"; echo "migrate: $(echo "$MIGRATE_DATABASE_URL" | sed 's/.*@//; s/[/?].*//')"
```

**You should see** two lines, both ending in `.neon.tech`. The `app:` line has `-pooler`, the `migrate:` line does not.
**If you see `localhost`:** stop. Something is wrong. Tell me.

Then test that we can reach the database:

```bash
psql "$MIGRATE_DATABASE_URL" -c "select version();"
```

**You should see** a line starting with `PostgreSQL` and then the version. If it waits for a while, this is Neon waking up. Wait up to a minute.

> Important: the `set -a; . ./.env.neon` command only affects **this terminal window**. Do all the Neon steps in this same window. Close the window when you finish. Never run these commands in a terminal where you work on your PC database.

---

## Part E — Build the tables (migrations)

Safe on an empty database. It only creates tables.

```bash
npm run db:deploy
```

**You should see:** "The following migration(s) have been applied" with 7 names, then "All migrations have been successfully applied".

Check:

```bash
npm run db:check
```

**You should see:** "No difference detected."

---

## Part F — Add places and commodities

Both are safe to run again. They delete nothing.

```bash
npm run db:seed:locations
npm run db:seed:commodities
```

**You should see:** lines such as "Places: ... added" and similar for commodities. A second run says "already there".

**Never run** `db:seed:demo` or `db:reset` on Neon.

---

## Part G — Create the one admin

1. Choose a **strong password** (at least 12 letters, numbers and symbols). Save it in your password manager. **Do not tell me.**
2. Open `backend/.env.neon` again and add **three more lines** (put the real password in the third):

```
ADMIN_PHONE=7011927502
ADMIN_NAME=Admin
ADMIN_PASSWORD="YOUR STRONG PASSWORD"
```

3. In the **same terminal window** as before, run:

```bash
set -a; . ./.env.neon; set +a; npm run db:seed
```

**You should see:** a message that the admin was created. The password is never printed. 4. **Delete the password line right away.** Open `backend/.env.neon` and remove the `ADMIN_PASSWORD` line. Save.

---

## Part H — Check the result

```bash
psql "$MIGRATE_DATABASE_URL" -c "select (select count(*) from locations) as places, (select count(*) from commodities) as commodities, (select count(*) from users) as users;"
```

**You should see:** one row with three numbers: some places (the exact number is not important, it must not be 0), a few commodities, and **users = 1**.

If you get an error, tell me the message.

Last, prove the app can talk to Neon through the **pooled** address (the one the live app will use). Run the API on your PC for a moment, pointed at Neon. Use a **different port** so your normal server on port 4000 is not touched:

```bash
PORT=4997 npm start
```

(If it says `dist` is missing, run `npm run build` first.) Then in **another** terminal:

```bash
curl -s localhost:4997/api/v1/health
```

**You should see** a JSON answer with `"status":"ok"`. In the first terminal you should see "Database connection OK". Stop it with **Ctrl+C**.

Tell me the result. I will also write a small login test with the admin you made (you type the password; I will not).

---

## Later changes to the tables (every new migration)

Some changes add a table or a column (a folder in `backend/prisma/migrations`). Render does **not** run migrations. You run them from your PC. The rule is simple:

1. **Migrate first, deploy second.** Run the new migrations on Neon **before** the new code goes live (before merging to `main`). The new code needs the new tables. Old code does not care about extra tables, so this order is always safe.
2. **Take a backup first** when the change is more than adding a table (see `backup-and-recovery.md`). Until the first real backup is done, Neon's own 6 hours of history is the only safety.
3. Do Parts C, D and E of this guide again (a new terminal window, the host check, then `npm run db:deploy` and `npm run db:check`). The list of applied names must match the new folders.
4. Merge to `main`. Render deploys by itself (Auto-Deploy "On Commit"). Wait until both services say **Live**.
5. Test the new feature on the live site.

**What if the code goes live before the migration?** Only the new feature fails (for example "Send enquiry" gives an error). The rest of the app works. Run the migration, and the feature starts working. No restart is needed.

**Not allowed during the beta without a separate plan:** a migration that **removes or renames** a column or a table, or changes the type of a column. It can break the code that is live at that moment. Such a change is done in two steps (first add the new thing and move the code, later remove the old thing), with a backup before each step.

---

## When you are done

1. Close this terminal window (it holds the secrets in memory).
2. Keep `backend/.env.neon`? It is safe from Git but it holds both addresses. **My advice: delete it** (`rm backend/.env.neon`). The password manager has the addresses. You can recreate the file when needed.
3. **Do not** run any of this in a terminal where `backend/.env` is your daily work.

## Common problems

| What you see                                              | What it means / what to do                                                                                         |
| --------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------ |
| `Can't reach database server` the first time              | Neon was asleep. Wait 10 seconds and run again.                                                                    |
| `password authentication failed`                          | A wrong or cut address. Copy it again from Neon (Connect). Check the quotes in `.env.neon`.                        |
| An error about `channel_binding`                          | Delete `&channel_binding=require` from the end of the address in `.env.neon` and try again. Tell me, so I note it. |
| An error about `sslmode`                                  | The address must keep `sslmode=require`. Copy it again from Neon.                                                  |
| Migrations say "prepared statement" or "pgbouncer" errors | You used the **pooled** address for migrations. `MIGRATE_DATABASE_URL` must be the **direct** one (no `-pooler`).  |
| The `app:` line shows `localhost`                         | You are not in the right window or the file was not read. Do not continue. Tell me.                                |

## What we will do next (not now)

- Create the Render API service and website (needs you to click, I guide).
- Write the backup script and test a restore.
