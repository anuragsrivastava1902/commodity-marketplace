# Implementation Plan — Village Commodity Marketplace

This document explains **how we will build the project step by step**.
It is based on the PRD. We are building from scratch because the old code is lost.

Written in simple English on purpose. If something is not clear, it is a bug in this document. Please tell us.

---

## 1. What we are building (in short)

A website where:

- **Sellers** (farmers, collection centres, traders) post what they have (for example, 300 litres of buffalo milk).
- **Buyers** (bigger collectors, dairies, traders) search, send enquiries, and agree on a price.
- **Admin** manages users, commodities and the platform.

We start with **milk**. But the system must work for **any commodity** (wheat, garlic, potato...) without changing the database design.

The most important success number is **real completed transactions**, not the number of sign-ups.

---

## 2. Main rules we will follow

1. **Small steps.** One module at a time. Each step ends with working, tested code.
2. **Generic, not milk-only.** Milk details (Fat %, SNF %) are _data_ an admin can configure. They are never hard-coded.
3. **Modular monolith.** One backend app, split into clear modules. No microservices.
4. **Clean layers.** Route → Controller → Service → Repository (database). No business logic in routes.
5. **Tests with every feature.** We do not leave tests for later.
6. **Docs with every API.** Swagger is updated in the same change as the API.
7. **Database changes only through Prisma migrations.**
8. **No secrets in code.** Use `.env` files.
9. **Do not build future phases early.** A feature in the roadmap is not approved just because it is listed.
10. **Simple UI.** Big buttons, simple words, few fields, works on a cheap phone with slow internet.

---

## 3. Tools we will use

| Part                | Tool                                     |
| ------------------- | ---------------------------------------- |
| Frontend            | React (with Vite), Tailwind CSS          |
| Backend             | Node.js + Express.js                     |
| Database            | PostgreSQL                               |
| Database tool (ORM) | Prisma                                   |
| Login               | JWT tokens, passwords hashed with bcrypt |
| Input checking      | Zod                                      |
| API docs            | OpenAPI / Swagger                        |
| Tests               | Vitest + Supertest                       |
| Code quality        | ESLint, Prettier                         |
| Version control     | Git + GitHub                             |
| Automatic checks    | GitHub Actions                           |
| Manual API testing  | Postman                                  |

Already on this computer: Node 20, npm 10, PostgreSQL 16, Git. Good — nothing big to install first.

> **Decided:** We use **TypeScript** for both backend and frontend. It catches many mistakes before the code runs and Prisma works very well with it.

---

## 4. Folder layout

```
Commodity-marketplace-project/
├── docs/                  ← all documents (this file, PRD, decisions)
├── backend/
│   ├── prisma/            ← schema, migrations, seed data
│   ├── src/
│   │   ├── config/        ← env, logger, constants
│   │   ├── middleware/    ← auth, errors, validation, rate limit
│   │   ├── modules/
│   │   │   ├── auth/
│   │   │   ├── users/
│   │   │   ├── organisations/
│   │   │   ├── locations/
│   │   │   ├── commodities/
│   │   │   ├── listings/
│   │   │   ├── offers/        (Phase 3)
│   │   │   ├── orders/        (Phase 3)
│   │   │   ├── payments/      (Phase 4)
│   │   │   └── notifications/ (Phase 4)
│   │   ├── app.ts         ← builds the Express app
│   │   └── server.ts      ← starts the server
│   └── tests/
├── frontend/
│   └── src/ (pages, components, api, hooks)
├── postman/               ← Postman collections
└── .github/workflows/     ← CI
```

Each backend module has the same files:

```
listings/
├── listings.routes.ts       ← URLs only
├── listings.controller.ts   ← reads request, sends response
├── listings.service.ts      ← business rules
├── listings.repository.ts   ← database calls (Prisma)
├── listings.schema.ts       ← Zod validation
└── listings.test.ts
```

A module should only talk to another module through that module's **service**, never straight into its tables.

---

## 5. Database design (generic on purpose)

### 5.1 Core tables

| Table                    | Purpose                                                                |
| ------------------------ | ---------------------------------------------------------------------- |
| `User`                   | A person who logs in                                                   |
| `Organisation`           | A business (farm, collection centre, dairy...)                         |
| `OrganisationMember`     | Links a User to an Organisation, with a role inside it                 |
| `Location`               | Village → Block → District → State (a tree, each row has a `parentId`) |
| `Unit`                   | Litre, kg, quintal, tonne, dozen...                                    |
| `Commodity`              | Milk, Wheat, Garlic...                                                 |
| `CommodityAttribute`     | The quality fields of one commodity (Fat %, SNF %, Moisture %...)      |
| `Listing`                | One "for sale" post                                                    |
| `ListingAttribute`       | The actual value of an attribute for one listing                       |
| `Offer`                  | Buyer's enquiry / price proposal (Phase 3)                             |
| `Order`, `OrderItem`     | A confirmed trade (Phase 3)                                            |
| `Transaction`, `Payment` | Record of money and delivery (Phase 3–4)                               |
| `Notification`           | Messages to users (Phase 4)                                            |

### 5.2 How we avoid milk-only design

`CommodityAttribute` describes _what can be filled in_:

| commodity | name       | type           | unit | required | min | max |
| --------- | ---------- | -------------- | ---- | -------- | --- | --- |
| Milk      | Fat %      | number         | %    | yes      | 0   | 15  |
| Milk      | SNF %      | number         | %    | yes      | 0   | 15  |
| Wheat     | Moisture % | number         | %    | no       | 0   | 30  |
| Garlic    | Grade      | choice (A/B/C) | –    | no       |     |     |

`ListingAttribute` stores the value a seller typed for one listing.
Adding a new commodity = adding rows. **No new tables, no new code.**
The form on the website is built from these rows automatically.

### 5.3 Rules

- Real foreign keys, unique constraints and indexes (for example on commodity, location, status, price).
- `Listing` keeps `quantityTotal` and `quantityAvailable`. This supports partial sale (500 L listed, 200 L sold → 300 L left).
- Quantity changes happen inside a **database transaction** so two buyers cannot buy the same litres.
- Roles are not "buyer OR seller". Any organisation can both buy and sell.
- Money uses `Decimal`, never floating point.
- Rows are soft-deleted or cancelled where history matters. Never silently lose trade history.

---

## 6. API rules

- Base URL: `/api/v1/...`
- Same response shape everywhere:

```json
{ "success": true, "data": {}, "meta": { "page": 1, "pageSize": 20, "total": 134 } }
```

```json
{
  "success": false,
  "error": { "code": "VALIDATION_ERROR", "message": "Quantity must be more than 0", "details": [] }
}
```

- Correct status codes: 200, 201, 400, 401, 403, 404, 409, 422, 429, 500.
- Lists always have **pagination**, plus search and filters.
- One central error handler. Controllers do not write their own error responses.
- Rate limit on login and register.
- Swagger page at `/api/docs`.

---

## 7. Step-by-step build plan

Each step has: **what we do** and **how we know it is done**.

### Phase 0 — Foundation (do this first, nothing user-visible yet)

**Step 0.1 — Project setup**

- `git init`, `.gitignore`, `.editorconfig`, root `README.md`.
- Create `backend/` and `frontend/` with their package files.
- Done when: both apps start with "hello world".

**Step 0.2 — Code quality tools**

- ESLint + Prettier for backend and frontend. `npm run lint`, `npm run format`.
- Done when: lint passes on a clean checkout.

**Step 0.3 — Backend skeleton**

- Express app, `app.ts` / `server.ts` split, config loader that validates `.env` with Zod.
- Logger (pino), `helmet`, `cors`, JSON body limit, `/api/v1/health` endpoint.
- Central error handler and the standard response helper.
- Done when: `GET /api/v1/health` returns the standard response; a wrong URL returns the standard 404.

**Step 0.4 — Database + Prisma**

- Create local PostgreSQL database (`commodity_marketplace`) and a test database.
- Install Prisma, write the first schema (User only), run first migration.
- `.env.example` with fake values, real `.env` never committed.
- Done when: `npx prisma migrate dev` works from an empty database.

**Step 0.5 — Test setup**

- Vitest + Supertest. Tests run against the test database, cleaned between tests.
- Done when: the health-check test passes with `npm test`.

**Step 0.6 — Swagger**

- Serve OpenAPI docs at `/api/docs`. Health endpoint documented as the example.
- Done when: the page opens in the browser.

**Step 0.7 — GitHub Actions**

- On every push/PR: install, lint, test (with a PostgreSQL service), build.
- Done when: a push shows a green check.

**Step 0.8 — Frontend skeleton**

- Vite + React + Tailwind, router, one API client file (axios or fetch wrapper), layout with mobile-first navigation.
- Add **i18next** (react-i18next) for translations. Put **all screen text in translation files** (`frontend/src/locales/en.json`), never directly in components. English is the only language now. Hindi (`hi.json`) will be added very soon, so the language switcher and a font that supports Devanagari should be easy to add.
- Done when: the home page loads and can call `/health`, and its heading text comes from `en.json`.

---

### Phase 1 — Core platform (replaces the old lost features and generalises them) — **Done**

**Step 1.1 — Auth module** _(old features F01, F02)_

- `POST /auth/register`, `POST /auth/login`, `GET /auth/me`.
- bcrypt hashing, JWT access token, validation, rate limit.
- Login with **phone number + password** (decided). Email is not needed. Phone number is stored in one standard format (for example `+919876543210`) and must be unique.
- Keep the login code ready for **OTP (SMS code) later**: put "how a user proves who they are" in its own small function, so we can add OTP without rewriting auth. Do not build OTP now.
- Frontend: register page, login page, token stored safely, protected routes. All text comes from `en.json`.
- Tests: duplicate user, wrong password, weak password, expired token.

**Step 1.2 — Users and roles** _(old features F03, F04)_

- System role on User: `USER` or `ADMIN`.
- `GET /users` (admin only) with pagination and search by name.
- `GET/PUT /users/me` for profile.
- Seed script creates the first admin from env values.
- Frontend: admin user list with search.

**Step 1.3 — Locations**

- Location tree table (state, district, block, village) and a seed of **Ayodhya district, Uttar Pradesh** (11 blocks and 835 gram panchayats): `npm run db:seed:locations`.
- `GET /locations?parentId=` for dropdowns and `GET /locations/:id` with the full path (both public since Step 1.7, for the marketplace place filter); admins add (`POST`) and change (`PUT`) places. Places are switched off, never deleted.
- Frontend: the reusable `LocationPicker` ("State → District → Block → Village", English and Hindi names) and the admin page `/admin/locations`.

**Step 1.4 — My business (organisations)**

- A person who wants to sell sets up **their business**: name, business type, place (a village) and contact phone. Buyers do not need one.
- **Decided (option B):** the creator is the only owner and a person has at most one business. The `OrganisationMember` table already exists (with a role), so staff and several businesses can be added later without a new data model. **Later, before Phase 3:** add and remove members, roles, and a person in several businesses.
- Business types: Farmer, Collection Centre, Trader, Wholesaler, Dairy, Processing Company (a label only).
- Rule: a user acts **as a business** when listing or trading (Step 1.6 checks the membership with one shared helper).
- Frontend: "My business" page.

**Step 1.5 — Units and commodities**

- Admin can create/edit/disable commodities, units and commodity attributes.
- Seed: Milk (Fat %, SNF %, density, milk type: cow/buffalo/mixed) and a few others (Wheat, Rice, Mustard, Garlic, Potato).
- `GET /commodities` (the list is public, because the marketplace filter needs it; one commodity needs a login), admin-only create/update.
- Frontend: admin screen `/admin/commodities` to manage units, commodities and their attributes. **Done.** (Milk density was left out for now; an admin can add it from the screen.)

**Step 1.6 — Listings** _(old features F05, F06)_

- Create, edit, cancel, view own listings, view history.
- Statuses: Draft, Active, Partially Fulfilled, Sold, Expired, Cancelled. Status rules live in one place in the service.
- Attribute values validated against the commodity's attribute rules.
- Frontend: "Post stock" form built **from the attribute list** of the chosen commodity; "My listings" page.
- Done when: a seller can post Milk and Wheat using the same form code. **Done.**
- How it ended up: no admin approval; the price is a simple price per unit; a listing has no unit of its own (always the commodity's unit, which cannot be changed once the commodity has listings); a listing stays Active until the seller cancels it (expiry is Step 2.3); a person with no business posts anyway, because the business is created with the first listing; only the owner can post and change for now. Website: `/listings`, `/listings/new`, `/listings/:id`.

**Step 1.7 — Marketplace browse** _(old feature F06)_

- `GET /listings` shows the listings that are **open for sale** (Active or Partly sold, business on, commodity on) from everyone, **newest published first**, in pages of up to 50. Filters: `commodityId` and `locationId` (a state, district, block or village). **No login needed.**
- `GET /listings/:id` is public for an open listing. A Draft, Cancelled, Sold, switched-off business or switched-off commodity gives the same 404 as a made-up id. The owner still reads their own in any status.
- The seller's **phone is sent only to logged-in people**. A visitor gets `phone: null`, sees "Log in to see the phone number", and comes back to the same listing after the login.
- `GET /commodities` and `GET /locations` became public (read only), so a visitor can use the filters.
- Website: `/marketplace` (list, two filters kept in the address, **Show more**) and `/marketplace/:id` (the listing, the seller box, Call button, "This is your listing" for the owner).
- Done when: a buyer account sees listings of different commodities. **Done.**
- How it ended up: no new database index was needed (checked with 100,000 listings: the existing status index is used and a deep page takes 18 ms). Quality filters and sorting by price are not included (later).

**Phase 1 finish line (from the PRD):**

- Admin can manage commodities. ✔ (`/admin/commodities`; the admin tests in `commodities.write.test.ts` and `attributes.write.test.ts`)
- Sellers can list different commodities. ✔ (the same Post stock form for Milk and Wheat; `listings.*.test.ts`)
- Buyers can view listings across commodities. ✔ (`/marketplace`, filter by commodity; `listings.browse.test.ts`, `Marketplace.test.tsx`)
- Milk fields are configured data, not code. ✔ (Fat %, SNF % and milk type are rows in `CommodityAttribute`; the form and the listing page read them)
- Swagger + Postman collection cover every endpoint. ✔ (a test checks that every route is in Swagger; Postman has every request)
- Phone numbers are stored in one format and are unique. ✔ (10 digits, first digit 5 to 9; `phone` is `@unique` in `schema.prisma`; `+91` is shown on screen only)
- The place for OTP exists. ✔ (`authenticators/password.authenticator.ts`: how a person proves who they are is one small function; OTP can be added next to it)

> The PRD says "existing users can still log in / existing listings remain". No old data exists, so this check is replaced by: _no data migration needed._

---

### Phase 2 — Marketplace improvements — Done

- **2.1 Price filter:** `minPrice` and `maxPrice` on the marketplace (the owner chose **price only** for now; quantity, quality such as Fat % at least 6, text search and sort by price come later). Add an index only if the query plan needs it. **Done.** Both ends are included, the website shows the price boxes only after a commodity is chosen, and no index was needed (100,000 listings: at most 13 ms).
- **2.2 Seller profile page — Done:** business info, village, member since, the open listings; the phone only for logged-in people.
- **2.3 Listing expiry — Done:** an **optional** `availableUntil` date chosen by the seller (open through the end of that day, India time). Hidden from buyers at once; a small job (at start and every hour) marks old listings as Expired; the seller can renew.
- **2.4 Closed listings — Done:** the seller finds Sold, Expired and Cancelled listings easily in My listings (not public).
- **2.5 Buyer requirements (backend) — Done** _(new, from the owner's "Buyer Demand Listings" idea)_: buyers publish **what they want to buy** (commodity, quantity and how often, optional quality minimums such as Fat at least 6.5, a place at any level, an optional expected price, a required end **date**, at most 90 days). A **separate module** (`requirements`) with its own tables, because supply and demand have different rules (the supply `listings` table and rules are **not changed**). Statuses Active, Paused, Closed, Expired; Pause keeps the date running. Public list and page with **no login**; the buyer's **phone only for logged-in people**; place matching goes both ways; expiry runs in the same hourly job as listings. **Needs Step 2.3 first.** **A requirement is not an order**: it reserves no stock and creates no transaction.
- **2.6 Buyer requirements (website) — Done:** the marketplace gets two tabs, **Available supply** and **Buyer requirements**; a form to post, My requirements, and a manage page (edit, pause, resume, close, renew). The menu stays at 5 items for now.
- Contact in 2.5 and 2.6 is by **phone only**. Interest, replies and a buyer inbox come in **Phase 3** as **one shared enquiry feature that works for supply listings and for requirements** (so nothing is built twice).
- After Phase 2: a **UI refresh** (one theme, listings first, filters in a sheet, new cards, a 4-item bottom menu, new detail pages with a Call bar), see `stories/UI-ui-refresh.md`.
- Low-bandwidth care: small pages, paginate, no big images.

### Phase 3 — Trading workflow

> Planning note: the enquiry feature of this phase must work for **both** supply listings and buyer requirements (Steps 2.5 and 2.6), as one module.

- **3.1 Offers/enquiries:** buyer picks quantity + proposed price on a listing.
- **3.2 Negotiation:** seller accepts, rejects or counters; buyer can answer a counter. Every step is saved (offer history).
- **3.3 Orders:** an accepted offer becomes an Order (Pending → Accepted → Confirmed → Dispatched → Completed; also Rejected, Cancelled, Partially Fulfilled).
- **3.4 Quantity safety:** reduce `quantityAvailable` inside a database transaction; update listing status to Partially Fulfilled / Sold.
- **3.5 Delivery and receipt:** seller marks dispatched with delivered quantity; buyer confirms receipt.
- **3.6 Transaction history page** for each organisation.
- Tests must cover two buyers racing for the last litres.

### Phase 4 — Trust and payment tracking

- Record payments made _outside_ the app (amount, date, method, reference). Partial payments allowed.
- Notifications (in-app first; SMS/WhatsApp later only if justified).
- Business verification (admin marks an organisation verified).
- Ratings for buyers and sellers; dispute records.

### Phase 5 — Commodity-specific features

Milk quality testing, Fat/SNF pricing rules, grading, moisture checks, collection-centre tools. Only after Phase 3 is proven with real users.

### Phase 6 — Analytics

Supply/demand, price trends, location-wise supply, business reports.

> We will plan Phases 2–6 in detail **only when we reach them**. Details will change after we learn from real users.

---

## 8. How we work on each feature (the loop)

1. Write down what the feature does (a few lines).
2. Add/adjust the Prisma schema → create a migration.
3. Write Zod schemas.
4. Write repository → service → controller → routes.
5. Write tests (happy path + errors + permission checks).
6. Update Swagger.
7. Add requests to the Postman collection.
8. Build the frontend screen.
9. Run lint + tests. Commit with a clear message.
10. Small pull request, CI green, then merge.

Git: `main` is always working. Work on short branches like `feature/listings-create`.

---

## 9. Security checklist (checked in every step)

- Passwords hashed with bcrypt; never returned by any API.
- All inputs validated with Zod (body, query, params).
- Prisma only (no string-built SQL) → protects against SQL injection.
- Role check on every protected route; users can only edit **their own organisation's** data.
- Rate limit on login/register.
- `helmet`, strict CORS, request size limit.
- Secrets only in `.env`. `.env.example` has fake values only.
- No sensitive data in logs.

---

## 10. Suggested order and rough effort

| Phase | What                     | Rough time (1 developer, part-time with AI help) |
| ----- | ------------------------ | ------------------------------------------------ |
| 0     | Foundation               | 3–5 days                                         |
| 1     | Core platform            | 2–3 weeks                                        |
| 2     | Marketplace improvements | 1 week                                           |
| 3     | Trading workflow         | 2–3 weeks                                        |
| 4     | Trust and payments       | 2 weeks                                          |

These are rough guesses, not promises.
**Recommended real-world checkpoint:** after Phase 2, show it to a few real collection centres and buyers. Their feedback should shape Phase 3.

---

## 11. Decisions and open questions

### Decided

| #   | Question                  | Answer                                                                                                                                 |
| --- | ------------------------- | -------------------------------------------------------------------------------------------------------------------------------------- |
| 1   | TypeScript or JavaScript? | **TypeScript**                                                                                                                         |
| 2   | Login method              | **Phone number + password.** OTP will be added in the future.                                                                          |
| 3   | Languages                 | **English first** during development. **Hindi very soon**, so we prepare for translation from day one (no hard-coded text on screens). |
| 9   | Old data                  | **None exists.** Nothing to import.                                                                                                    |

What this means for the build:

- All screen text goes in translation files. API error messages use stable **error codes** (like `VALIDATION_ERROR`) so the frontend can show them in any language.
- User names, village names and commodity names are data, so they may need Hindi names later. Plan: `Commodity` and `Location` get a `name` plus an optional Hindi name field (`nameHi`) when we reach those steps.
- Use UTF-8 everywhere so Hindi text saves and shows correctly. Use a font that supports Devanagari.
- Phone numbers are stored in one standard format and are unique per user.
- Keep a place in the auth code where OTP can be added later.

### Still open (not needed for Phase 0, answer before the step shown)

4. **Who can see listings?** **Decided: anyone, without a login.** The seller's phone number is shown **only to logged-in people** (a visitor is asked to log in, then comes back to the listing). Messages and enquiries come in Phase 3. See Step 1.7.
5. **Does an admin approve new users/listings,** or can anyone post immediately? **Decided: no approval for now.** Anyone with a login can post (a Draft first, then Publish).
6. **Pricing unit for milk:** price per litre, or per kg, or by Fat/SNF? **Decided for now: a simple price per unit** (the commodity's unit, litre for milk). Pricing by Fat and SNF is not part of Phase 1.
7. **Buying and selling as one user:** ~~is the "one-person organisation" idea in Step 1.4 acceptable?~~ **Decided: option B.** A business record with one owner now; a buyer does not need a business; staff and several businesses per person come later, before Phase 3. See Step 1.4.
8. **Hosting:** where will this run later? _(before Step 0.7 deploy work, or later)_
9. **Starting area:** ~~which state/district first?~~ **Decided: Ayodhya district, Uttar Pradesh.** The "Village" level holds **gram panchayats**. The data comes from a file the owner provides (see Step 1.3, story S2).

---

## 12. What we will NOT do now

Online payments, delivery management, AI pricing, demand forecasting, milk analyser hardware, accounting, microservices, multi-country support.

---

## 13. First actions after you approve this plan

1. Questions 1–3 and 9 in Section 11 are decided. The rest can wait until the step shown next to them.
2. We do **Phase 0, Steps 0.1 → 0.8**.
3. We stop and show you a working health check, Swagger page, green CI and an empty React page.
4. Then we begin Phase 1, Step 1.1.
