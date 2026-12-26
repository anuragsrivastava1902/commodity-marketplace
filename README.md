# Village Commodity Marketplace

![CI](https://github.com/anuragsrivastava1902/commodity-marketplace/actions/workflows/ci.yml/badge.svg)

A website where farmers, collection centres, traders and dairies can post what they have to sell, find buyers, and agree on prices. We start with **milk**, and the system is built so other commodities (wheat, garlic, potato...) can be added later.

## Tech stack

- Frontend: React, TypeScript, Tailwind CSS
- Backend: Node.js, Express.js, TypeScript
- Database: PostgreSQL with Prisma
- Login: phone number + password (JWT)
- Tests: Vitest + Supertest
- Quality: ESLint, Prettier, GitHub Actions

## Documents

- [Product Requirements (PRD)](docs/PRD.md) — what we are building and why
- [Implementation Plan](docs/IMPLEMENTATION_PLAN.md) — how we build it, step by step
- [Stories](stories/README.md) — small tasks that follow the plan
- [How to document an API](docs/HOW_TO_DOCUMENT_AN_API.md) — add every new endpoint to Swagger

## Folders

| Folder               | What is inside                      |
| -------------------- | ----------------------------------- |
| `docs/`              | PRD and implementation plan         |
| `stories/`           | Small work items (Jira-like)        |
| `backend/`           | API server (Express + TypeScript)   |
| `frontend/`          | Website (React + Vite + TypeScript) |
| `postman/`           | Postman collections for API testing |
| `.github/workflows/` | Automatic checks that run on GitHub |

## How to run

You need **Node.js 20 or newer** and **Git**. (PostgreSQL 16 is needed later, from Step 0.4.)

1. Get the code and go into the folder:
   ```bash
   git clone git@github-personal:anuragsrivastava1902/commodity-marketplace.git
   cd commodity-marketplace
   ```
2. Install everything (root, backend and frontend):
   ```bash
   npm run install:all
   ```
3. Create the databases (see "Create the database" below).
4. Make your own settings file for the backend, then put your real `DATABASE_URL` in it:
   ```bash
   cp backend/.env.example backend/.env
   ```
5. Build the database tables:
   ```bash
   npm run db:migrate --prefix backend
   ```
6. Start both apps:
   ```bash
   npm run dev
   ```
7. Open them:
   - Backend health check: http://localhost:4000/api/v1/health (shows `"status": "ok"`)
   - API documentation (Swagger): http://localhost:4000/api/docs
   - Frontend: http://localhost:5173 (shows the heading `Village Commodity Marketplace`)

**Use the website on a phone (same Wi-Fi):**

```bash
npm run dev:lan
```

It finds the Wi-Fi address of your computer (for example `192.168.1.74`), starts the backend and the website for the network, and prints the address to open. Open that address (`http://192.168.1.74:5173`) on the phone **and** on the computer (not `localhost`: the backend only allows the address(es) in `CORS_ORIGIN`). No file is changed: the address is passed as `CORS_ORIGIN` and `VITE_API_URL` for this run only. If the computer has more than one address, give the right one: `npm run dev:lan -- 192.168.1.50`. `npm run dev:lan -- --dry` only shows the plan. If the phone cannot open it: check the same Wi-Fi (not a guest network), and the firewall (`sudo ufw allow 5173/tcp` and `sudo ufw allow 4000/tcp`). This is for testing only (plain `http`).

**Note for hosting later:** the website has several pages (like `/marketplace`). The web server must send `index.html` for every URL it does not know, otherwise refreshing a page such as `/marketplace` shows an error. `npm run dev` already does this.

**Settings for login and limits (`backend/.env`):**

| Setting                                                  | What it does                                                                                                                                                                                                                                                                                                                                                                                                                                               |
| -------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `JWT_SECRET`                                             | Secret for login tokens. Required, at least 32 characters. Never save it in Git. `.env.example` shows a command that makes one.                                                                                                                                                                                                                                                                                                                            |
| `JWT_EXPIRES_IN`                                         | How long a login lasts (default `7d`).                                                                                                                                                                                                                                                                                                                                                                                                                     |
| `BCRYPT_ROUNDS`                                          | How slow password hashing is (default `12`).                                                                                                                                                                                                                                                                                                                                                                                                               |
| `RATE_LIMIT_ENABLED`                                     | `true` (default) slows down people who try many passwords (login: 10 failed tries per 15 minutes for the same IP and phone) or make many accounts (register: 20 per hour per IP). Answer: `429 TOO_MANY_REQUESTS`.                                                                                                                                                                                                                                         |
| `TRUST_PROXY`                                            | How many proxy servers are in front of the API (default `0`). **Set it correctly when you host the API behind a proxy or load balancer**, otherwise all people look like one IP and the limits hit everybody.                                                                                                                                                                                                                                              |
| `VAPID_PUBLIC_KEY`, `VAPID_PRIVATE_KEY`, `VAPID_SUBJECT` | Browser push alerts (Step 3B). **All three, or none** (with none, push is simply off). Make the keys once with `npx web-push generate-vapid-keys`. The private key is a **secret**: only in the hosting settings, never in Git. The subject is shown to the push services (use a project address like `mailto:alerts@example.com`). Push works only on HTTPS (the live site, or `localhost` on a computer), not on the Wi-Fi address of `npm run dev:lan`. |

**Login (Step 1.1).** People log in with a **10-digit mobile number** (first digit 5 to 9, no `+91`) and a password (8 to 72 characters, at least 1 letter and 1 number). The website shows `+91` only on screen.

| Endpoint                                                                                         | What it does                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                              |
| ------------------------------------------------------------------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `POST /api/v1/auth/register`                                                                     | Creates an account and logs the person in (`201`, user and token).                                                                                                                                                                                                                                                                                                                                                                                                                                                        |
| `POST /api/v1/auth/login`                                                                        | Logs in (`200`, user and token). Wrong phone or password: the same `401` message.                                                                                                                                                                                                                                                                                                                                                                                                                                         |
| `GET /api/v1/auth/me`                                                                            | Shows the logged-in user. Needs `Authorization: Bearer <token>`.                                                                                                                                                                                                                                                                                                                                                                                                                                                          |
| `GET /api/v1/users`                                                                              | **Admin only.** Lists users, newest first. Query: `page`, `pageSize` (at most 100), `search` (name contains the text).                                                                                                                                                                                                                                                                                                                                                                                                    |
| `GET /api/v1/users/me`                                                                           | Shows my profile.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                         |
| `PUT /api/v1/users/me`                                                                           | Changes my name. Only `name` is saved. The phone and role cannot be changed here.                                                                                                                                                                                                                                                                                                                                                                                                                                         |
| `GET /api/v1/locations`                                                                          | Places for dropdowns. No `parentId` gives the states. With `parentId` it gives the children. **Public** (the marketplace filter uses it; a wrong token is 401).                                                                                                                                                                                                                                                                                                                                                           |
| `GET /api/v1/locations/:id`                                                                      | One place with its full path (state down to the place).                                                                                                                                                                                                                                                                                                                                                                                                                                                                   |
| `POST /api/v1/locations`                                                                         | Admin only. Adds a place (state, district, block or village) under the right parent.                                                                                                                                                                                                                                                                                                                                                                                                                                      |
| `PUT /api/v1/locations/:id`                                                                      | Admin only. Renames a place, sets its Hindi name, or switches it off or on.                                                                                                                                                                                                                                                                                                                                                                                                                                               |
| `POST /api/v1/organisations`                                                                     | Sets up my business (name, type, village, phone). I become its owner. One business per person for now.                                                                                                                                                                                                                                                                                                                                                                                                                    |
| `GET /api/v1/organisations/me`                                                                   | My business with its place path, or `organisation: null` when I have none.                                                                                                                                                                                                                                                                                                                                                                                                                                                |
| `PUT /api/v1/organisations/:id`                                                                  | Owner only. Changes the name, type, phone or village of my business, or switches it off or on.                                                                                                                                                                                                                                                                                                                                                                                                                            |
| `GET /api/v1/units`                                                                              | Needs a login. The units (Litre, Kilogram...). An admin can add `?includeInactive=true` to see switched-off ones.                                                                                                                                                                                                                                                                                                                                                                                                         |
| `GET /api/v1/commodities`                                                                        | **Public** (the marketplace filter uses it; a wrong token is 401). The commodities, each with its one unit and its quality details (attributes) in order. Switched-off things are hidden (an admin can add `?includeInactive=true`).                                                                                                                                                                                                                                                                                      |
| `GET /api/v1/commodities/:id`                                                                    | Needs a login. One commodity the same way. A switched-off one gives `404` (an admin can read it).                                                                                                                                                                                                                                                                                                                                                                                                                         |
| `POST /api/v1/units`, `PUT /api/v1/units/:id`                                                    | Admin only. Add a unit; change its name, Hindi name or symbol; switch it off or on (`409 UNIT_IN_USE` while an active commodity uses it).                                                                                                                                                                                                                                                                                                                                                                                 |
| `POST /api/v1/commodities`, `PUT /api/v1/commodities/:id`                                        | Admin only. Add a commodity (its `code` is written once and never changes); change its name, Hindi name or unit; switch it off or on.                                                                                                                                                                                                                                                                                                                                                                                     |
| `POST /api/v1/commodities/:id/attributes`, `PUT /api/v1/commodities/:id/attributes/:attributeId` | Admin only. Add a quality detail (a `NUMBER` with a range, or a `CHOICE` with options) and change or switch it off. Its `key` and `type` never change.                                                                                                                                                                                                                                                                                                                                                                    |
| `POST /api/v1/listings`                                                                          | Needs a login. Post stock; saved as a **Draft**. An optional `availableUntil` (`YYYY-MM-DD`: today or later, at most 365 days ahead; else 400 `DATE_IN_PAST` or `DATE_TOO_FAR`) is the last day the listing is open. The unit is always the commodity's unit. A person with no business can send `business` and a village: the business is created with the first listing.                                                                                                                                                |
| `PUT /api/v1/listings/:id`                                                                       | Owner business only. Change quantity, price, village, description, `availableUntil` (the last day, or `null` to remove it) or the list of quality values (all values are checked again with today's rules). Draft or Active only.                                                                                                                                                                                                                                                                                         |
| `POST /api/v1/listings/:id/publish`, `POST /api/v1/listings/:id/cancel`                          | Owner business only. Draft → Active, and Draft or Active → Cancelled (final). Each change writes one history event.                                                                                                                                                                                                                                                                                                                                                                                                       |
| `POST /api/v1/listings/:id/renew`                                                                | Owner business only. An **Expired** listing becomes Active again with a new `availableUntil` (required, `YYYY-MM-DD`). Any other status gives 409.                                                                                                                                                                                                                                                                                                                                                                        |
| `GET /api/v1/listings`                                                                           | **Public, no login.** The marketplace: listings open for sale (Active, business on, commodity on), newest published first, `pageSize` 1 to 50. Filters `commodityId`, `locationId` (a state, district, block or village), and `minPrice` / `maxPrice` (price per unit, both ends included, at most 2 decimals; `minPrice` above `maxPrice` is 400). `sellerId` (only one business). The seller `phone` is `null` for a visitor and sent only with a valid token. A wrong token is 401. 300 requests per 5 minutes per IP. |
| `GET /api/v1/sellers/:id`                                                                        | **Public, no login.** One seller: the business name and type, its village, since when, and the number of listings open for sale now. The `phone` is `null` for a visitor and sent only with a valid token. A made-up id and a switched-off business give the same 404. The seller's listings are `GET /api/v1/listings?sellerId=`.                                                                                                                                                                                        |
| `GET /api/v1/requirements`                                                                       | **Public, no login.** Open buyer requirements (what buyers want to buy; **not an order**), newest first. Filters: `commodityId`, `locationId` (matches both ways), `frequency`, `minQuantity`, `buyerId`. The buyer `phone` is `null` for a visitor.                                                                                                                                                                                                                                                                      |
| `GET /api/v1/requirements/:id`                                                                   | **Public** for an open requirement; a hidden or made-up id gives the same 404. The owner sees any status.                                                                                                                                                                                                                                                                                                                                                                                                                 |
| `POST /api/v1/requirements`                                                                      | Post a requirement (login). A person with no business sends `business` with its village. Place of any level, `validUntil` today to 90 days ahead, at most 20 open per business.                                                                                                                                                                                                                                                                                                                                           |
| `GET /api/v1/requirements/mine`                                                                  | My business's requirements (`group=open\|closed` or `status`).                                                                                                                                                                                                                                                                                                                                                                                                                                                            |
| `PUT /api/v1/requirements/:id`                                                                   | Change while Active or Paused (commodity fixed).                                                                                                                                                                                                                                                                                                                                                                                                                                                                          |
| `POST /api/v1/requirements/:id/pause`, `/resume`, `/close`, `/renew`                             | Status changes by the owner; renew gives a new date to an Expired one.                                                                                                                                                                                                                                                                                                                                                                                                                                                    |
| `GET /api/v1/requirements/:id/history`                                                           | Status history (owner). The job that expires old requirements runs with the listing job every hour.                                                                                                                                                                                                                                                                                                                                                                                                                       |
| `GET /api/v1/listings/mine`                                                                      | Needs a login. My listings (newest first, pages, filters `status` and `commodityId`, or `group=open` (Draft, Active, Partly sold) / `group=closed` (Sold, Expired, Cancelled, the most recently closed first, each with `closedAt`; `group` with `status` is 400); no business gives an empty list).                                                                                                                                                                                                                      |
| `GET /api/v1/listings/mine/counts`                                                               | Needs a login. How many listings my business has in each status (every status is there, also with 0; zeros when there is no business). Used for the chips in My listings.                                                                                                                                                                                                                                                                                                                                                 |
| `GET /api/v1/listings/:id`                                                                       | **Public** when the listing is open for sale (the seller `phone` is `null` for a visitor). The owner business can read its listing in any status (`isMine` is true). Everything else gives `404`, the same as a made-up id.                                                                                                                                                                                                                                                                                               |
| `GET /api/v1/listings/:id/history`                                                               | Owner business only. The status changes of a listing, oldest first.                                                                                                                                                                                                                                                                                                                                                                                                                                                       |

The token lasts **7 days** (`JWT_EXPIRES_IN`). There is no refresh token yet: when it ends, the person logs in again. The website keeps the token in the browser's `localStorage` (only `frontend/src/auth/tokenStorage.ts` touches it). In Swagger, press **Authorize** and paste the token. In Postman, run **Register** (it makes a new phone number each time), then **Login** and **Me**: the token is saved and sent by itself.

Website pages: `/` (**Home**, no login needed: a greeting with the business village, two buttons **Sell stock** and **Post requirement**, a row for what is active for me (only when something is), four commodity icons, and the latest stock and requirements; there is no service status card any more, the backend still has `/health`), `/marketplace` (**no login needed**: two tabs as a grey pill, **Goods for sale** and **Buyers want** (`?type=requirements`: what buyers want to buy, with filters for commodity, how often, at least this quantity and place, **Post a requirement**, and the line that a requirement is not an order); `/marketplace/requirements/:id` is one requirement (price, quantity, place and last day at a glance; the buyer card is a link; a fixed **Call buyer** bar at the bottom for logged-in people, **Log in** for a visitor; no bottom menu on this page, a **Back** button in the header); `/requirements` (My requirements with Open and Closed), `/requirements/new` (post one; a person with no business fills a small business box) and `/requirements/:id` (manage: edit, pause, resume, close, renew); a seller page also shows that business's open requirements. The supply tab has the open listings of everybody, newest first, with commodity chips (**All** and the real commodities) and a **Filters** button that opens a bottom sheet with **Commodity**, **Place** (a state, district, block or village) and, after a commodity is chosen, a **Lowest price** and a **Highest price** box; **Show results** applies them, **Clear filters** removes them; the filters stay in the address; **Show more** adds the next page), `/sellers/:id` (**no login needed**: one seller with the village, member since, the number of open listings, the phone with a **Call** button for logged-in people (a visitor sees **Log in** and comes back), and all the seller's open listings; the seller name on a listing opens it), `/marketplace/:id` (one listing for buyers, same look as a requirement: price and quantity with the full unit name, place, **Available until** date when there is one, quality tags when there are some, the seller card as a link, and a fixed **Call seller** bar at the bottom for logged-in people; a visitor sees **Log in** and comes back to the same listing; the owner sees **Manage this listing**; no bottom menu on this page), `/login`, `/register`, `/account` (needs a login; others go to the login page and come back after they log in; a profile header with the name and phone and an **Edit** button to change the name, then rows for My business, My listings and My requirements), and `/business` (needs a login: **My business**. A person who sells sets up a business with a name, type, village and phone, then sees it as a card and can edit it or switch it off; a person who only buys never needs this page), and `/admin/users` (admins only: all users with search by name and pages; a normal user sees "Not allowed"). Admins get a **Manage users** and a **Manage places** button on My account. **Log out** is on My account (it asks first). The bottom menu has four items: Home, Marketplace, Sell and My account (a visitor sees Log in). The look is described in `docs/UI_GUIDE.md`. `/admin/locations` (admins only) lets an admin browse the places (State, District, Block, then the villages of a block), add a place, rename it, add a Hindi name, and switch it off or on. The choice boxes at the top are the reusable `LocationPicker` component. `/listings` (needs a login, menu item **Sell** with two tabs **Listings** and **Requirements**: **My listings**, newest first, with **Open** and **Closed** buttons (kept in the address as `?group=closed`; a closed card shows "Closed on 25 Dec"), and chips inside each with the number of listings, for example **Drafts (1)** and **Active (3)**, and **Show more**), `/listings/new` (**Post stock**: one form in three cards (What are you selling?, Where is the stock?, More details) for every commodity, its quality boxes come from the commodity, the unit is in the labels, a known village is one line with **Change**, and the buttons are in a bar at the bottom; a person with no business just picks the village and the business is created with the first listing) and `/listings/:id` (one listing: facts at a glance, a status badge, quality tags, the history as a timeline with the newest event first, no bottom menu, a **← My listings** button in the header, and a bar at the bottom with **Edit**, **Publish** and **Cancel listing** for the statuses that allow them; an **Expired** listing shows a **Renew listing** box with a new last day). The Post stock and Edit forms have an optional **Available until** date box. `/admin/commodities` (admins only, button **Manage commodities** on My account) lets an admin add and change units, commodities and their quality details (numbers with a range, or choices), and switch them off. Nothing is deleted.

Other commands:

| Command               | What it does                          |
| --------------------- | ------------------------------------- |
| `npm run dev`         | Starts backend and frontend together  |
| `npm run build`       | Builds both apps                      |
| `npm run install:all` | Installs packages in all three places |

Note: `backend/.env` is for your own computer only. It is ignored by Git and must never be saved to GitHub.

## Create the database

The backend uses PostgreSQL. Do this once on your computer.

1. Make sure PostgreSQL 16 is running (`psql --version` works).
2. Choose a password for the app database user. Use only letters and numbers (this keeps the connection URL simple). **Do not save it in Git.**
3. Run the SQL file as the PostgreSQL admin user. This creates the user `commodity_app` and two databases: `commodity_marketplace` (development) and `commodity_marketplace_test` (tests):
   ```bash
   read -s -p "Choose a password for commodity_app: " DB_PASSWORD; echo
   sudo -u postgres psql -v app_password="$DB_PASSWORD" -f backend/scripts/create-databases.sql
   ```
4. Put the same password in your own `backend/.env` (this file is never saved in Git):
   ```
   DATABASE_URL=postgresql://commodity_app:YOUR_PASSWORD@localhost:5432/commodity_marketplace
   TEST_DATABASE_URL=postgresql://commodity_app:YOUR_PASSWORD@localhost:5432/commodity_marketplace_test
   ```
5. Check that it works:
   ```bash
   psql "$(grep ^DATABASE_URL= backend/.env | cut -d= -f2-)" -c "select 1"
   ```

It is safe to run step 3 again. Anything that already exists is skipped.

## Database commands

Run these from the project folder with `--prefix backend` (for example `npm run db:migrate --prefix backend`), or from inside `backend/`.

| Command               | What it does                                                                                                                                                                                                |
| --------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `db:migrate`          | Creates and applies a migration in development (use this after you change `prisma/schema.prisma`)                                                                                                           |
| `db:deploy`           | Applies existing migrations only. Used for CI and production                                                                                                                                                |
| `db:test:deploy`      | Applies existing migrations to the **test** database                                                                                                                                                        |
| `db:generate`         | Rebuilds the Prisma client (also runs after `npm install`)                                                                                                                                                  |
| `db:studio`           | Opens Prisma Studio to look at the data                                                                                                                                                                     |
| `db:reset`            | **Deletes all data** in the development database and rebuilds it from the migrations                                                                                                                        |
| `db:seed`             | Creates the **first admin** from `ADMIN_PHONE`, `ADMIN_NAME`, `ADMIN_PASSWORD` (see below)                                                                                                                  |
| `db:seed:demo`        | Adds 26 demo users with Indian names (development database only; the fake password is in the script)                                                                                                        |
| `db:seed:locations`   | Adds the places of Ayodhya district (1 state, 1 district, 11 blocks, 835 gram panchayats) from `prisma/seed-data/locations.json`. Safe to run again                                                         |
| `db:seed:commodities` | Adds 5 units (Litre, Kilogram, Quintal, Tonne, Dozen) and 6 commodities (Milk, Wheat, Rice, Mustard, Garlic, Potato) with their quality details from `prisma/seed-data/commodities.json`. Safe to run again |
| `convert:ayodhya`     | One-time: makes `locations.json` from the Panchayati Raj PDF (needs `pdftotext`; keeps names only)                                                                                                          |

`db:reset` refuses to run when `NODE_ENV=production` or when the database is not on this computer.

### Create the first admin

1. Add three lines to `backend/.env` (they are only used by this command, the API does not need them): `ADMIN_PHONE` (10 digits, first digit 5 to 9, no `+91`), `ADMIN_NAME`, and `ADMIN_PASSWORD` (8 to 72 characters, at least 1 letter and 1 number). The rules are the same as on the Register page.
2. Run `npm run db:seed --prefix backend`. It prints the phone with only the last 4 digits and **never prints the password**.
3. **Remove `ADMIN_PASSWORD` from `backend/.env`.** Then log in on the website or in Swagger with that phone and password.

It is safe to run again: if the admin exists, nothing changes (`Admin already exists`). If a normal user already has that phone, the user becomes an admin and **keeps their own password and name**. It refuses a disabled user. It deletes nothing, so it also works with `NODE_ENV=production` (it needs `tsx`, so install with dev tools on that machine).

### Places (locations)

`npm run db:seed:locations --prefix backend` adds the places of **Ayodhya district, Uttar Pradesh**: 1 state, 1 district, 11 blocks and 835 gram panchayats (848 places). In the app a gram panchayat is the "Village" level. The command checks the whole file first, writes everything in one transaction, and is safe to run again: a place that already exists is skipped and **never changed** (an admin may have renamed it or switched it off). It deletes nothing, so it also works with `NODE_ENV=production`.

`npm run db:seed:commodities --prefix backend` adds the starter **units, commodities and quality details** (15 attributes, such as Fat % and SNF % for milk) from one readable file, `prisma/seed-data/commodities.json`. It checks the whole file first, writes everything in one transaction, and is safe to run again: a row that already exists is skipped and **never changed** (an admin may have renamed or switched it off). It deletes nothing. The attribute list is a first draft that someone who knows the trade should check; an admin can change it later from the website (Step 1.5, S6).

The data comes from the Panchayati Raj Department, Uttar Pradesh (a printed page, 21 December 2026). **Only the block and gram panchayat names are used.** The page also has names and mobile numbers of people. They are never copied, and the PDF itself is **not saved in Git** (`backend/private-data/` is ignored). The gram panchayats have English names only for now. The licence of the data has not been checked yet.

To use another area later: put the new file in `backend/private-data/`, adjust the expected numbers in `backend/scripts/convert-ayodhya.ts` (it stops if the numbers are different), and run `npm run convert:ayodhya --prefix backend`.

Migration files in `backend/prisma/migrations/` are saved in Git. Never edit a migration that has been shared. Create a new one instead.

## Listing end date and the expiry job

- A listing can have an **`availableUntil`** day (`YYYY-MM-DD`). It is open **through the end of that day in India time (IST, Asia/Kolkata)**: "until 25 Dec" is shown on 25 Dec and hidden from 26 Dec. No date means "until the seller cancels". `todayInIndia()` (`backend/src/utils/today.ts`) is the only place that says what today is.
- The rule "is this listing open for sale?" has one place (`listings.visibility.ts`): status Active or Partly sold, business on, commodity on, and the date not passed. So a listing **disappears at midnight India time even if the job has not run yet**.
- The job `expireListings()` (`backend/src/jobs/expireListings.ts`) marks every Active or Partly sold listing whose date has passed as **Expired** and writes a history event with no user ("the system"). It runs **when the server starts and then every hour** (not in tests; tests call it). It is safe to run twice or on two servers at once. If the host stops idle servers, the status is tidied late, but buyers never see an old listing.
- An Expired listing is brought back with `POST /api/v1/listings/:id/renew` and a new date. Edit is not allowed on an Expired listing.

## Testing

| Command                               | What it does                                                |
| ------------------------------------- | ----------------------------------------------------------- |
| `npm test`                            | Runs all backend tests once (works from the project folder) |
| `npm run test:watch --prefix backend` | Runs tests again each time you save a file                  |
| `npm run typecheck --prefix backend`  | Checks the types of the code and the tests                  |

- Tests use **only** the test database `commodity_marketplace_test` (`TEST_DATABASE_URL` in `backend/.env`). The tests stop at once if that setting is missing, is the same as `DATABASE_URL`, or the database name does not end with `_test`.
- Before the tests start, all migrations are applied to the test database. Before **each** test, all tables are emptied.
- A test sits next to the code it tests (for example `src/modules/health/health.test.ts`). Shared helpers are in `backend/tests/helpers/`.

How to write a new test:

1. Create `something.test.ts` next to the code (copy `health.test.ts` as an example).
2. Call the API with `request(app).get('/api/v1/...')` (Supertest). Create test data with the helpers, for example `createTestUser()`.
3. Check the answer with `expect(...)`, then run `npm test`.

Every new feature must come with its tests.

## Automatic checks (CI)

Every push to `main` and every pull request starts **CI** on GitHub (`.github/workflows/ci.yml`). It runs three jobs at the same time, each on a clean cloud computer:

| Job        | What it checks                                                                                                                                                      |
| ---------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `format`   | Code style of all files (Prettier)                                                                                                                                  |
| `backend`  | Install, lint, type check, build, builds the database from the migrations on a real PostgreSQL, checks that the schema and the migrations match, and runs all tests |
| `frontend` | Install, lint, type check, tests and build of the website                                                                                                           |

- See the result on GitHub: **Actions** tab. A green check ✓ next to a commit means all checks passed. A red cross ✗ means open the run, open the red step and read the log.
- **Do not merge when CI is red.**
- CI uses throw-away database values written in the workflow file. It never uses your `backend/.env`.
- Run the same checks on your computer before you push: `npm run format:check`, `npm run lint`, `npm run typecheck --prefix backend`, `npm test` and `npm run build`.
- Changed `prisma/schema.prisma`? Run `npm run db:migrate --prefix backend` and commit the new migration folder. CI fails when the schema and the migrations do not match (`npm run db:check --prefix backend` shows the same on your computer).

### Make GitHub block red pull requests (optional, set up once)

Useful when you start working with pull requests or when more people join:

1. On GitHub open the repository → **Settings** → **Branches**.
2. Under "Branch protection rules" click **Add branch protection rule** (or "Add classic branch protection rule").
3. Branch name pattern: `main`.
4. Tick **Require a pull request before merging** and **Require status checks to pass before merging**.
5. In the search box add the checks `format`, `backend` and `frontend`.
6. Click **Create**.

## Code quality

| Command                | What it does                                           |
| ---------------------- | ------------------------------------------------------ |
| `npm run lint`         | Checks backend and frontend code for mistakes (ESLint) |
| `npm run format`       | Fixes the style of all files (Prettier)                |
| `npm run format:check` | Only checks the style, changes nothing                 |

Run `npm run lint` and `npm run format:check` before you commit.
