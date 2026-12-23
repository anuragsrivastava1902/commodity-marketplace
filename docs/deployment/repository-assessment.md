# Deployment Assessment — Can we put the app on the internet for a beta?

Written in simple English on purpose. If something is not clear, it is a bug in this document. Please tell us.

**Status:** Assessment only. Nothing was changed in the code. Nothing was created on Render or Neon.
**Date:** 23 Dec 2026
**Plan we assessed:** Render (website + API) and Neon (database), all on free plans, for a **small beta**: a few invited users, possibly some real businesses.

---

## 1. The short answer

**Yes, it is possible.** The app is already built in a way that makes this easy. We need **a few small code changes** (about 5) and **some setup work that only you can do** (create the accounts and paste the secret values into the dashboards).

The free plans are fine for a **beta**. They are **not** fine for a service that people depend on every day. This document explains the difference so you can decide with open eyes.

---

## 2. First, what is "deploying"? (from the very beginning)

Today the whole app runs on **your computer**. When you switch it off, the app is gone. Deploying means we rent computers on the internet that stay on, and we put the app there.

The app has **three parts**. Each part needs a home:

| Part           | What it is                                           | Where it lives today  | Where it will live         |
| -------------- | ---------------------------------------------------- | --------------------- | -------------------------- |
| **Website**    | The pages people see (React). Just files.            | Your PC, port 5173    | Render "Static Site"       |
| **API server** | The brain. Checks logins, saves and reads data.      | Your PC, port 4000    | Render "Web Service"       |
| **Database**   | Where everything is saved (users, listings, prices). | PostgreSQL on your PC | Neon (PostgreSQL in cloud) |

The website talks to the API server. The API server talks to the database. **People never talk to the database directly.**

Two things change when we move:

1. **Addresses change.** `localhost:4000` becomes something like `https://our-api.onrender.com`. Every place that holds an address must be a **setting**, not typed into the code. (Good news: ours already are.)
2. **Secrets must be kept safe.** The database password and the login secret (`JWT_SECRET`) must be typed into the Render dashboard. They must **never** be saved in GitHub.

---

## 3. What is already good (no work needed)

| Check                                                 | Result | Why it matters                                                                                 |
| ----------------------------------------------------- | ------ | ---------------------------------------------------------------------------------------------- |
| Settings come from environment values                 | Good   | The same code can run on your PC and in the cloud. Only the settings differ.                   |
| Settings are checked at start                         | Good   | If a setting is missing or wrong, the server stops and says which one. No silent half-working. |
| `JWT_SECRET` has no default value                     | Good   | We cannot accidentally go live with a known secret. It must be at least 32 letters.            |
| `.env` files are not in GitHub                        | Good   | Checked. Only `.env.example` files (with fake values) are saved.                               |
| The website reads the API address from `VITE_API_URL` | Good   | Changing the API address later needs no code change.                                           |
| Database changes are saved as migration files         | Good   | `npm run db:deploy` builds an empty database safely. CI already proves this on every push.     |
| Standard PostgreSQL only                              | Good   | No special extensions. We can move to another PostgreSQL company later.                        |
| Start script exists (`npm start`)                     | Good   | Runs the built server `node dist/server.js`.                                                   |
| Health page exists (`/api/v1/health`)                 | Good   | Render can use it to know the server is alive. It does **not** touch the database (see 5.4).   |
| Server shuts down cleanly                             | Good   | It handles the "please stop" signal Render sends on every new deploy.                          |
| Login uses a header, not cookies                      | Good   | Simpler and safer for two different website addresses (website and API).                       |
| Seed data is in GitHub and safe to repeat             | Good   | Places and commodities seeds skip what already exists. They delete nothing.                    |
| No file uploads, no email, no SMS                     | Good   | Render's free disk is wiped on every restart. We store no files, so nothing can be lost there. |
| Rate limits, strict headers, no secrets in logs       | Good   | Basic protection is already there.                                                             |
| API docs (Swagger) are off in production by default   | Good   | Strangers cannot browse our API map.                                                           |
| CI runs on every push and pull request                | Good   | With auto-deploy from `main` and pull requests only, bad code is stopped before it goes live.  |

---

## 4. What we must change or set up before going live

Sorted by importance. "Size" is how much work it is.

### 4.1 The build will fail on Render as the app is today — **must fix** (size: tiny)

Render may build in "production mode". In this mode a build can **skip** helper packages (called devDependencies). Render's own page says `NODE_ENV=production` is set "at runtime" only, so the build probably installs them, but the page does not say it clearly. We do not depend on a guess: our build command asks for them by name. Our build needs three of them: `typescript` (to build), `prisma` (to prepare the database code) and, for seeds, `tsx`.

**Fix:** set the Render build command to install the helpers too (`npm install --include=dev && npm run build`). It works in both cases. No code change.

### 4.2 Neon needs two kinds of database address — **must fix** (size: small)

Neon gives two addresses for the same database:

- **Pooled** (host name has `-pooler`): good for the running app, many users.
- **Direct**: needed for migrations (changing the database structure).

Today our code uses one address (`DATABASE_URL`) for both. **Fix:** add one optional setting for the migration address. If it is not set, the old behaviour stays, so your local setup does not change.

We must also make sure the secure connection (`sslmode=require`) works with our database driver.

### 4.3 The free database goes to sleep — **must fix** (size: small)

Neon free **suspends the database after about 5 minutes without use**. The first request after that wakes it up. This takes a moment (usually 1–3 seconds, sometimes more).

Today, if the database cannot be reached **when the server starts**, the server **stops at once**. That is fine on your PC. In the cloud it can cause a restart loop.

**Fix:** try a few times with short waits (for example 5 times, 3 seconds apart), then stop with a clear message. Not forever.

We also need to **test what happens to a connection that was open while the database went to sleep.** Some database drivers crash the whole server in this case. We will test it for real; we will not guess.

### 4.4 Rate limit needs one setting — **must set** (size: tiny, a Render setting)

Render puts a "front door" (a proxy) in front of our server. Without `TRUST_PROXY=1`, every user looks like the same one IP address, and the login limit would block everyone together. The code already supports this setting. We only have to set it.

### 4.5 Website address in `CORS_ORIGIN` — **must set** (size: tiny, a Render setting)

The API only answers the exact website address we allow. We set `CORS_ORIGIN` to the Render website address. Not `*`, only that one address.

This allows **only one** address today. For the later move to your own domain, we want to allow **two addresses for a short time** (the old and the new one). **Fix:** let `CORS_ORIGIN` take a list separated by commas. (size: small)

### 4.6 The website needs a "rewrite" rule — **must set** (size: tiny, a Render setting)

Our website has many "pages" (`/marketplace`, `/account`), but it is really **one** file (`index.html`). If someone opens or refreshes `/marketplace` directly, Render looks for a file with that name, finds nothing, and shows "Not found". We add one rule in the Render dashboard: every path shows `index.html`.

### 4.7 First data in the new database — **must plan** (size: small, done by you from your PC)

The new database is empty. We need three things in it:

1. Run the **migrations** (builds all tables). Safe on an empty database.
2. Run the **locations** seed and the **commodities** seed. Safe to repeat.
3. Create **one admin** (your phone, name and a strong password).

**You said fresh start**, so we do not copy anything from your PC database. Demo users (`db:seed:demo`) must **never** be run on the real database.

**Danger to remember:** the seed commands read `backend/.env`, which points to your **PC database**. When we seed Neon, we must pass the Neon address for that one command and check the host name first. We will write this as a step-by-step checklist with a "check the host name" step.

### 4.8 Small things (size: tiny)

- The startup message says `http://localhost:4000` even in the cloud. Only a wrong message, not a bug. We will fix the text.
- Node version: `.nvmrc` says 20. We will tell Render to use the same.

---

## 5. What the free plans mean for a beta with real businesses

### 5.1 Render free API server sleeps

After **about 15 minutes with no visitors**, the API goes to sleep. The next visitor waits **up to about a minute** while it wakes up. After that it is fast.

**What it means:** The first person of the day may think "this app is broken". For invited testers, we can tell them once. For real businesses, this is a bad first impression.

### 5.2 Our hourly "expiry" job only runs while the server is awake

The job that marks old listings and requirements as **Expired** runs every hour inside the server. When the server sleeps, it does not run.

**Is this a problem? Not for correctness.** Buyers never see an expired listing, because the "visible" rule also checks the date itself. Only the **label** (Expired) and the **history entry** come late. When the server wakes, the job runs at once and catches up. For a beta, this is fine.

### 5.3 Neon free: limited space, limited recovery

- About **1 GB** of storage. Our data is small (text only). A beta will not fill it.
- About **100 hours/month** of "database awake" time. With sleep after 5 minutes, a small beta fits.
- **Limited history** for recovery (a few hours to a day, not weeks). If someone deletes data by mistake, we may not get it back.

**Because real businesses may enter real data, we will not rely on this.** We will add our own **backup**: a regular `pg_dump` copy saved on your PC (and one more place). We will also **test a restore** once, because a backup that was never tested is only a hope.

### 5.4 About the health check

Render pings a health address to see if the server is alive. We point it to the existing `/api/v1/health`, which does **not** call the database. This is on purpose. If the health check woke the database every few minutes, Neon would never sleep and the free hours would be used up.

### 5.5 Plans and limits change

Free-plan numbers above are the ones in your Render document. Companies change them. **Before we start, you should read the current free plan page of both companies** and tell me if something is different. I do not want to build on old numbers.

### 5.6 The plan to move to paid later

The code is not tied to Render or Neon. Moving up means changing a plan in the dashboard (Render: about $7 a month for an API that never sleeps; Neon: a paid plan with longer recovery). No code change. **Our suggested trigger:** move to paid before the first real business depends on the app for daily work, or when testers complain about the slow first load.

---

## 6. Things only you can do

I cannot create accounts, accept terms, or type passwords for you. That is a safety rule, and it is also good practice: **I should never see your database password or `JWT_SECRET`.**

| Task                                                                 | Who                         |
| -------------------------------------------------------------------- | --------------------------- |
| Create a Neon account and a database project                         | You                         |
| Create a Render account                                              | You                         |
| Connect Render to your GitHub repository                             | You                         |
| Paste secrets into Render (DB address, `JWT_SECRET`, admin password) | You                         |
| Run the seed and migration commands for Neon from your PC            | You (I give exact commands) |
| Write the config, scripts and guides                                 | Me                          |
| Tell you each click, in order, with what to expect on screen         | Me                          |

You said these tools are new to you. So each setup guide will have **one step per click**, say **what you should see** after the step, and say **what to do if you do not see it**.

---

## 7. Extra points because real businesses may use the beta

These are not technical blockers, but they matter when real people trust you with their data.

1. **Tell testers it is a beta.** One short line on the sign-up page or in your message: data may be reset, the app may be slow at first.
2. **Personal data.** The app stores names, phone numbers and business details. A short privacy note (what we keep, who can see the phone number) is a good idea before real businesses join. This is a business/legal decision for you; I can help draft simple words.
3. **Your own password rule.** The admin password must be strong and kept only in your password manager. The seed prints no password. We will remove `ADMIN_PASSWORD` after the first run.
4. **Login stays 7 days** (the `JWT_EXPIRES_IN` setting). There is no "log out everywhere" button. If a phone is lost, the token works until it expires. Acceptable for a beta; we will note it as a known limit.
5. **Who answers when something breaks?** Decide one contact (WhatsApp number or email) to show to testers.
6. **Reset if needed.** Because the database starts fresh, a clean reset before the "real" start is possible. After real businesses enter data, **never reset**.

---

## 8. Moving to your own domain later, without breaking the app

This is possible because of how the app is built. The rules are simple:

1. **Never type an address into the code.** Addresses live only in settings. (Today: true.)
2. **Moving the website:** add the domain in Render, set the DNS record at your domain company, and Render makes the secure certificate. Then add the new address to `CORS_ORIGIN` (old and new together). Later remove the old one.
3. **Moving the API** (for example `api.yourname.in`): same steps, then change `VITE_API_URL` and **rebuild the website** (the address is baked in during the build).
4. **One catch:** the login token is saved in the browser **per website address**. On a new address, users must **log in once again**. This is normal and harmless; we will warn the testers.
5. Keep the old `onrender.com` address working for a few weeks.

---

## 9. Proposed order of work (after your approval)

Small steps, each one checked before the next. All of them follow your rules: inspect first, no risky database action without your yes, no "success" claim without proof.

| #   | Step                                                                                               | Needs you?                |
| --- | -------------------------------------------------------------------------------------------------- | ------------------------- |
| 1   | This assessment (done, waiting for your review)                                                    | Your review               |
| 2   | Settings and server fixes in code: 4.2, 4.3, 4.5 (list), 4.8, with tests                           | No                        |
| 3   | Test it all on your PC against a **throw-away local database**, including "database went to sleep" | No                        |
| 4   | Guide: create the Neon database (click by click)                                                   | **Yes, you click**        |
| 5   | Run migrations and seeds on Neon (I give commands, you run them)                                   | **Yes, you run, I check** |
| 6   | Guide: create the Render API service, with settings 4.1, 4.4, 4.5                                  | **Yes, you click**        |
| 7   | Guide: create the Render website, with setting 4.6                                                 | **Yes, you click**        |
| 8   | Real check: register, log in, post a listing, from a phone                                         | Both                      |
| 9   | Backup script, and a tested restore                                                                | Both                      |
| 10  | Short guides: rollback, troubleshooting, going paid, own domain                                    | No                        |

We will write a **separate story file** for each step, **only when we reach it**, as you asked.

---

## 10. Questions still open

1. **Region.** Render and Neon should be near your users and near each other. For India, Singapore is the nearest for both. Is that OK?
2. **Who is the production admin** (name and phone number)? Only needed at step 5.
3. **Backup place.** Besides your PC, where can a second copy of the backup go (for example a private Google Drive folder)?
4. **Real-business testers.** Roughly how many people in the first month? (Under ~50 is fine for free plans. A few hundred needs paid from the start.)
5. **Privacy note.** Do you want me to draft a simple one?
