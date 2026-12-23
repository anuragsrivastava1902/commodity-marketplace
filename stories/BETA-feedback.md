# BETA-feedback — Feedback from beta testers

**Why:** A beta tester wanted to give feedback, but the app had no place for it. Testers should be able to tell us about a problem or an idea inside the app, and the admin should be able to read it.

**Decisions made with the owner:**

1. Feedback is **saved in our database** (not only a WhatsApp or email link), so nothing is lost and we know the page and the phone type.
2. Only **logged-in** people can send it (we know who sent it, and spam is lower).
3. The form has a **kind** (A problem, An idea, Something else) and a **message** (1 to 1000 letters). No screenshots. The app also saves the **page** the person came from (the path only, no query) and the browser text.
4. The link is in **My account** (a row) and a small link at the bottom of **Home**. The bottom menu stays at 4 items.
5. The admin reads it on **My account > Feedback from users** and marks each message **New, Seen or Done**.

---

## BETA-FB-S1 — The API

**Status:** Done  
**Depends on:** P1.1, P1.2

**Story:** As a tester, I want to send feedback; as the admin, I want to read it and mark it.

**Tasks (done):**

- New table `feedback` (sender, kind, message, page, browser text, status, dates). One migration. The old tables are not changed. A person who sent feedback cannot be deleted.
- `POST /api/v1/feedback`: any logged-in person. The sender comes from the login, never from the body. The browser text is cut at 300 letters. The answer is only the id.
- `GET /api/v1/feedback`: admin only, newest first, pages, filter `status`. Shows the sender name and phone.
- `PATCH /api/v1/feedback/:id/status`: admin only.
- Limit: 10 messages per hour for each person (counted per person, not per IP).
- Swagger (tag Feedback) and the Postman folder Feedback are updated.

**Done when:** tests pass for: no login (401), normal user on the admin list (403), the sender taken from the login, trimming, the length limits, a wrong kind, the filter and the total, the admin change of status, an unknown id (404), the 11th message (429) and the Swagger paths.

---

## BETA-FB-S2 — The website

**Status:** Done in code, NOT checked on a phone  
**Depends on:** BETA-FB-S1

**Tasks (done):**

- Page **Send feedback** (`/feedback`, login needed): three pills for the kind, one box with a letter count, a Send button, and a thank-you page with a Go back link. The message stays when sending fails.
- A row **Send feedback** in My account, and a small link at the bottom of Home. Both remember where the person came from.
- Admin page (`/admin/feedback`): filter All / New / Seen / Done, pages of 10, and buttons to mark a message. A normal user sees "Not allowed".
- English and Hindi text.

**Done when:** tests for sending, the empty message, a server problem, Hindi, the login redirect, the admin list, the filter, marking a message and a normal user pass; the owner has tried it on a phone (English and Hindi).

**Not done on purpose:** replies to the tester, email or WhatsApp alerts to the admin, screenshots. Add them only if the beta shows they are needed.

**Production:** this adds a database migration. Run `npm run db:deploy` on Neon (with a backup first, see `docs/deployment/backup-and-recovery.md`) **before** merging to `main`, otherwise the new endpoint fails on the live site.
