# Backup and recovery

> **Status: scripts are ready, but the first real backup of Neon is NOT done yet.** The owner will do Parts A to C later. The scripts were tested only on throw-away local databases. The Docker way (needed because Neon is PostgreSQL 18) and the real Neon backup are still untested.
>
> **Do it before real businesses enter real data.** Until then, the 6-hour history of Neon is the only safety.

Written in simple English. This guide is for the Neon database.

## Why we need it

Neon free keeps only **6 hours** of history, and it makes no regular backups. If someone deletes data by mistake, or a bad change damages the data, after 6 hours **it is gone**. Real businesses may enter real data, so we keep **our own copies**.

A backup is only useful if you have **tested a restore**. So this guide has both.

## The rules

1. **Backup files hold personal data** (names, phone numbers). Never put them in Git, WhatsApp, or email. The repository ignores `*.dump` files as a safety net.
2. Keep **two copies**: one on your PC, one in a private place (your Google Drive, in a **locked** file, see Part C).
3. **How often:** once a week during the beta with invited testers. **Every day** from the day a real business enters real data. Also **before every database change** (migration) on Neon.
4. The scripts only **read** the database when they back up. They never delete anything, also not old backups. You delete old backups yourself (keep at least the last 4 weeks).

## What the scripts do

| Script                                                 | What it does                                                                                                                                                  |
| ------------------------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| [`scripts/backup-db.sh`](../../scripts/backup-db.sh)   | Saves the database in one file in `~/commodity-backups` (only you can read it). Checks the file.                                                              |
| [`scripts/restore-db.sh`](../../scripts/restore-db.sh) | Puts a backup file into an **empty** database. It **refuses** to run on a database that has tables, so it cannot damage live data. It asks you to type `yes`. |

**The version problem:** Neon runs PostgreSQL 18, but your PC has the tools for version 16. The tool must not be older than the server. The scripts see this and run the tool from the **official `postgres:18` Docker image** instead. Nothing is installed on your PC. The first time, Docker downloads that image once (a few hundred MB). Docker is already on your PC.

## Part A — Make a backup

1. Open a **new** terminal window.
2. Put the **direct** Neon address (the host **without** `-pooler`) in the setting `BACKUP_DATABASE_URL` for this window only. Open your password manager, copy `NEON direct`, and type:

```bash
read -rs -p "Paste the direct Neon address, then press Enter: " BACKUP_DATABASE_URL; echo; export BACKUP_DATABASE_URL
```

(Nothing shows while you paste. That is on purpose. The address is not saved in any file.)

3. Run:

```bash
cd ~/lab/Commodity-marketplace-project && ./scripts/backup-db.sh
```

**You should see:**

- `Backing up the database on: ep-...ap-southeast-1.aws.neon.tech` (it must say neon.tech, not localhost)
- `Local pg_dump is version 16, the server is 18: using Docker image postgres:18.` (the first time, Docker downloads the image)
- `Done: /home/you/commodity-backups/backup_2026-..._....dump (about 100 KB or more)`

4. Close the terminal window.

**If it says the Docker image cannot be pulled or Docker is not allowed:** tell me what it printed.

## Part B — Test the restore (do this once, now, and again after big changes)

We restore into a **new, empty database on your PC**, never into Neon. Then we compare numbers.

1. Make an empty test database on your PC (your normal local PostgreSQL). Use your normal PC database address from `backend/.env` for the admin part. Run in a terminal in the `backend` folder:

```bash
set -a; . ./.env; set +a; psql "$DATABASE_URL" -c "CREATE DATABASE restore_test"
```

2. Restore the newest backup into it:

```bash
cd ~/lab/Commodity-marketplace-project
TARGET_DATABASE_URL="${DATABASE_URL%/*}/restore_test" ./scripts/restore-db.sh "$(ls -t ~/commodity-backups/backup_*.dump | head -1)"
```

Type `yes` when it asks. **You should see:** `Restored. Tables: 14` (or more, if we add tables later).

3. Compare:

```bash
psql "${DATABASE_URL%/*}/restore_test" -c "select (select count(*) from locations) as places, (select count(*) from commodities) as commodities, (select count(*) from users) as users;"
```

**You should see** the same numbers as on Neon (848 places, 6 commodities, and the number of users you have).

4. Remove the test database:

```bash
psql "$DATABASE_URL" -c "DROP DATABASE restore_test"
```

**Careful:** `DATABASE_URL` here is your **PC** database. Do this in a window where you did **not** load `.env.neon`.

## Part C — Second copy (locked)

The file holds personal data, so lock it with a password before it leaves your PC.

```bash
cd ~/commodity-backups && gpg --symmetric --cipher-algo AES256 "$(ls -t backup_*.dump | head -1)"
```

It asks for a password (twice). Save the password in your password manager, **not** in the same Drive folder. It makes a `.dump.gpg` file. Upload **only** the `.gpg` file to a **private** Google Drive folder, then delete the `.gpg` file from your PC if you like. (If `gpg` is not installed, tell me. There is another way.)

To open it later: `gpg --decrypt file.dump.gpg > file.dump`.

## If something goes wrong (recovery)

**A. Some data was deleted by mistake, less than 6 hours ago.** Neon can go back in time (Console → your project → **Restore** / **Backups**). Do this **first**, it is the fastest. Tell me before you click, and we will write the exact steps.

**B. More than 6 hours ago, or the database is damaged.** Use the last backup:

1. In Neon, make a **new project** (Singapore). Do the same steps as the [Neon guide](neon-postgresql-setup.md) up to **Part B** (get the two addresses).
2. Restore the backup into the new empty database with `restore-db.sh` (`TARGET_DATABASE_URL` is the **direct** address of the new project).
3. Run `npm run db:check` against it (with `MIGRATE_DATABASE_URL`) to make sure the tables match the code.
4. In Render, change `DATABASE_URL` of the API to the **pooled** address of the new project. Render deploys again.
5. Check that login works and the data is there.

Everything entered **after** the backup is lost. This is why the backup should be fresh.

## Not done yet (known gaps)

- No automatic schedule. You run it by hand. (A reminder in your phone calendar is enough for the beta.)
- The Neon live run of the script and the Docker path are tested **by you** in Part A. I tested the scripts on throw-away local databases only (backup, restore, refusal on a non-empty database, cancel with `no`, bad input).
