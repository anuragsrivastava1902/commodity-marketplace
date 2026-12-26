# Render setup — click by click

Written in simple English. **You** do the clicks and paste the secrets. **I** never see your secrets.

**Goal:** the API and the website live on the internet, on free plans, talking to your Neon database.

**Time:** about 45 minutes. Most of it is waiting for builds.

> Render may rename a button now and then. If a field is called something a little different, take the nearest one and tell me what you see. If a field is not on your screen at all, stop and tell me. Do not guess with secrets.

---

## What we checked on Render's own pages (23 Dec 2026)

| Item                  | Free plan                                                                                                                                             |
| --------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------- |
| API sleeps            | After **15 minutes** without visitors. The next visitor waits **about 1 minute**.                                                                     |
| Hours                 | 750 instance hours per month for your account. One API that is awake all month needs about 744. A sleeping API does not use hours.                    |
| Disk                  | **No lasting disk.** Files are wiped on restart. We store no files, so this is fine.                                                                  |
| Extra commands        | **No "pre-deploy command"** on free. So we run database changes from your PC, not from Render.                                                        |
| Website (Static Site) | Free.                                                                                                                                                 |
| Bandwidth, build time | Free plans share a monthly amount. See **Billing → Monthly Included Usage** to find your numbers. If you use all, the services stop until next month. |
| Your own domain       | Allowed on free, with a free secure certificate (HTTPS).                                                                                              |
| Port                  | Render gives the API a port in the `PORT` setting (it is 10000). Our app already reads `PORT`. **Do not set `PORT` yourself.**                        |

---

## The plan in one picture

1. Make a long random secret on your PC (for login tokens).
2. Create the **API** (Web Service) on Render. Give it the settings below.
3. Create the **website** (Static Site) on Render. Give it the API address.
4. Go back to the API and tell it the website address (so the browser is allowed to talk to it).
5. Test.

Why this order? The website needs the API address, and the API needs the website address. We break the circle by creating the API first with a guessed website address, then fixing it in step 4.

---

## Part 0 — Before you start

- Your Neon database is ready (done).
- Your code is on GitHub, on the `main` branch (done, CI is green).
- Your two Neon addresses are in your password manager. **For Render you need only the pooled one** (with `-pooler` in the host).
- Render is connected to your GitHub (you will do this in Part B).

---

## Part A — Make the login secret

The API signs login tokens with a secret. It must be long and random. In a terminal:

```bash
node -e "console.log(require('crypto').randomBytes(48).toString('base64url'))"
```

Copy the text it prints into your **password manager** with the label `RENDER JWT_SECRET`. Do not post it anywhere else, and do not reuse your PC's secret (use a **new** one).

---

## Part B — Create the API (Web Service)

1. In Render, click **New** → **Web Service**.
2. Choose **Git provider** → **GitHub**. If Render asks to connect GitHub, click through. When GitHub asks which repositories, choose **Only select repositories** and pick `commodity-marketplace` only.
3. Select the repository `commodity-marketplace`.
4. Fill in the form:

| Field              | Value                                                      |
| ------------------ | ---------------------------------------------------------- |
| **Name**           | `commodity-marketplace`                                    |
| **Region**         | **Singapore**                                              |
| **Branch**         | `main`                                                     |
| **Root Directory** | leave empty                                                |
| **Language**       | Node                                                       |
| **Build Command**  | `cd backend && npm install --include=dev && npm run build` |
| **Start Command**  | `cd backend && npm start`                                  |
| **Instance Type**  | **Free**                                                   |

5. Open **Advanced** (or **Environment Variables**) and add these settings. Use **Add Environment Variable** for each:

| Name           | Value                                                                           |
| -------------- | ------------------------------------------------------------------------------- |
| `NODE_VERSION` | `20`                                                                            |
| `NODE_ENV`     | `production`                                                                    |
| `DATABASE_URL` | your **pooled** Neon address (from the password manager)                        |
| `JWT_SECRET`   | the secret from Part A                                                          |
| `CORS_ORIGIN`  | `https://commodity-marketplace-web.onrender.com` (a guess; we fix it in Part D) |
| `TRUST_PROXY`  | `1`                                                                             |
| `DOCS_ENABLED` | `false`                                                                         |

Do **not** add `PORT`, `ADMIN_PASSWORD` or `MIGRATE_DATABASE_URL`. The API does not need them.

6. Find **Health Check Path** (in Advanced) and write: `/api/v1/health`
7. Find **Auto-Deploy** (in Advanced, or later in the service's **Settings**). Choose **After CI Checks Pass**.
   This means Render deploys only after GitHub CI is green. If you cannot find it now, set it in **Settings** after the first deploy.
8. Click **Deploy web service**.

**You should see:** a log screen. It runs `npm install`, then `tsc` (the build), then the server starts. At the end: **"Your service is live"**, and near the top an address like `https://commodity-marketplace.onrender.com`.

The first build takes about 3–6 minutes.

**If the name is taken:** Render adds letters to the address. Use whatever address you see. It will be in the top left of the service page.

**What we really got (23 Dec 2026):** the API is `https://commodity-marketplace.onrender.com` (we named it `commodity-marketplace`, without `-api`). We keep this name. The address only goes into `VITE_API_URL` (users never see it), and it will change anyway when you move to your own domain. Renaming a service in Settings changes only the name in the dashboard, not the `onrender.com` address (to be checked on Render's own page). To get an address with `-api` you must delete the service and create it again. It is not worth it.

### Check the API

Open this in your browser (use your real address):

`https://commodity-marketplace.onrender.com/api/v1/health`

**You should see:** text with `"status":"ok"`. If it loads slowly the first time, that is the free plan waking up.

Now the check that touches the database (this must give `401`, not `500`). In a terminal, with your real address:

```bash
curl -s -o /dev/null -w "%{http_code}\n" -X POST https://commodity-marketplace.onrender.com/api/v1/auth/login -H 'content-type: application/json' -d '{"phone":"7011927502","password":"wrong-password-1"}'
```

`401` = the API reached Neon and found your admin user.

Tell me the real API address (it is public, not a secret).

---

## Part C — Create the website (Static Site)

Before this, you need the API address from Part B.

1. Click **New** → **Static Site**.
2. Select the same repository `commodity-marketplace`.
3. Fill in:

| Field                 | Value                                                       |
| --------------------- | ----------------------------------------------------------- |
| **Name**              | `commodity-marketplace-web`                                 |
| **Branch**            | `main`                                                      |
| **Root Directory**    | leave empty                                                 |
| **Build Command**     | `cd frontend && npm install --include=dev && npm run build` |
| **Publish Directory** | `frontend/dist`                                             |

4. Add environment variables:

| Name           | Value                                                                                                                                         |
| -------------- | --------------------------------------------------------------------------------------------------------------------------------------------- |
| `NODE_VERSION` | `20`                                                                                                                                          |
| `VITE_API_URL` | the API address from Part B, **only the address**, for example `https://commodity-marketplace.onrender.com`. No `/` at the end, no `/api/v1`. |

(The API address is public. It is safe here. Never put a secret in a `VITE_` setting: anyone can read it in the browser.)

5. Click **Deploy static site**. Wait for **"Your site is live"**.

### Add the rewrite rule (important)

Without it, opening or refreshing a page like `/marketplace` shows "Not found".

1. Open the static site → **Redirects/Rewrites** (in the menu, or in **Settings**).
2. Click **Add Rule** and fill in:

| Field           | Value         |
| --------------- | ------------- |
| **Source**      | `/*`          |
| **Destination** | `/index.html` |
| **Action**      | **Rewrite**   |

3. Save.
4. In **Settings**, set **Auto-Deploy** to **After CI Checks Pass** here too.

Tell me the real website address.

---

## Part D — Tell the API the website address

Now the API must allow the website. Until then the browser will block the login with a "CORS" error.

1. Open the **API** service → **Environment**.
2. Change `CORS_ORIGIN` to the real website address, for example `https://commodity-marketplace-web.onrender.com`. Only the address: no `/` at the end, no path.
3. Save. Render deploys again (1–3 minutes).

---

## Part E — Test it for real (on your phone too)

1. Open the website address in your browser. The first load can take up to a minute (the API wakes up).
2. Go to a page like `/marketplace`, then **refresh** the page. It must **not** show "Not found". (This proves the rewrite rule.)
3. **Log in as the admin** (phone `7011927502` and the password from your password manager). **You** type the password.
4. Open the same website on your **phone** with mobile data (not your Wi-Fi). Register a test user, log in, look around.
5. Check that the API documentation is **not** public: open `https://YOUR-API-ADDRESS/api/docs`. It must say not found (`DOCS_ENABLED=false`).

When you finish testing, tell me what you saw. If you made test users, we will remove them by a safe command before real users join.

---

## Auto-deploy needs the Render GitHub App

Render deploys by itself on every push to `main` only when the **Render GitHub App** is installed on the repository. If it is not, nothing happens on a push and only **Manual Deploy** works (this really happened: GitHub showed "There aren't any GitHub Apps installed on this repository").

How to check: on GitHub open the repository, then **Settings**, then **GitHub Apps**. **Render** must be in the list. If it is not: install it at `https://github.com/apps/render` for this repository, then in Render open each service, **Settings**, **Build**, **Repository**, **Edit**, and choose the repository again. When you do this, check the Build Command and the Publish Directory again (the form may show other values). A good test is a small push: the **Events** tab must show "Deploy started" for the new commit.

---

## Common problems

| What you see                                          | What it means / what to do                                                                                                                                                                                                                        |
| ----------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Build fails: `tsc: not found` or `prisma: not found`  | The helper packages were not installed. Check that the Build Command has `--include=dev`. Tell me the log.                                                                                                                                        |
| Build fails with a Node version message               | Check `NODE_VERSION` is `20`. Tell me the log.                                                                                                                                                                                                    |
| Service starts, then stops: "Invalid settings"        | A setting is missing or wrong. The log says which one. Common: `JWT_SECRET` too short, `CORS_ORIGIN` has a `/` or a path.                                                                                                                         |
| Log: "Database not reachable yet (try 1 of 5)"        | Neon is waking up. It tries 5 times. If all fail, check `DATABASE_URL` (copy it again from the password manager).                                                                                                                                 |
| Log: an error about `channel_binding`                 | Remove `&channel_binding=require` from `DATABASE_URL`, save, and wait for the redeploy. Tell me.                                                                                                                                                  |
| Website opens but login says "network error"          | Look at the browser console (F12). A "CORS" message means `CORS_ORIGIN` is not the exact website address. Or `VITE_API_URL` was wrong when the site was built. After fixing it, **redeploy the website** (the address is baked in at build time). |
| `/marketplace` refresh says "Not found"               | The rewrite rule is missing or wrong (Part C).                                                                                                                                                                                                    |
| First visit is very slow                              | Normal on free: the API was asleep (about 1 minute).                                                                                                                                                                                              |
| Login is blocked for everyone after a few wrong tries | Check that `TRUST_PROXY` is `1`.                                                                                                                                                                                                                  |

## Things to remember

- **Never run `db:reset` or `db:seed:demo` against Neon.**
- A new database migration is **not** run by Render. Before you merge a pull request that has a migration, you run `npm run db:deploy` yourself against Neon (we will write that rule in the migrations guide).
- Every merge to `main` deploys by itself after CI is green. To undo a bad deploy: open the service → **Events/Deploys** → pick the earlier good deploy → **Rollback**. (A migration does not roll back. We will write that guide.)
- To move to your own domain later, see section 8 of the [assessment](repository-assessment.md).
