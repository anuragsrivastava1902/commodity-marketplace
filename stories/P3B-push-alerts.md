# Step 3B — Browser push alerts

**Goal:** A person gets a free alert on their phone or computer, even when the browser is closed, when **their business gets a new enquiry** or **their enquiry gets a reply**. Tapping it opens that enquiry.

**Source:** The product manager's PRD "Browser Push Notifications", reviewed in `docs/IMPLEMENTATION_PLAN.md` → **Phase 3B** (read that section first: it has the table "the PRD, point by point"). It was moved from Phase 4 to here. This file turns it into stories.

**Before you start:** Phase 3A is done (enquiries and replies exist). This step adds **one new table** (a migration, run on Neon before the push) and the library `web-push`. Push is **off** when the keys are not set, so local work and tests need nothing.

## The rule (written on every screen and in Swagger)

**An alert is a help, not a promise.** It can be late or missing (battery savers, no Google services, Block). The Home banner of Phase 3A and the phone call stay as they are.

## Decisions for this step

| #   | Decision                | Choice                                                                                                                                                                                                                                                                                                                                                                                                                                    |
| --- | ----------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 1   | Technology              | Standard **Web Push** with **VAPID** keys, the `web-push` library on the API, and a small service worker `sw.js`. No Firebase, no OneSignal, no paid service.                                                                                                                                                                                                                                                                             |
| 2   | Events (owner)          | Only **two**: **NEW_ENQUIRY** (to the business that owns the stock or the requirement) and **NEW_REPLY** (to the person who sent the enquiry). Nothing else in v1. No broadcast, no admin form (the owner decided).                                                                                                                                                                                                                       |
| 3   | Who gets it             | NEW_ENQUIRY: every member of the receiver business (today one: the owner). NEW_REPLY: the sender person. **Never the person who did the action.**                                                                                                                                                                                                                                                                                         |
| 4   | The text (owner)        | **Full information**, in the language saved with the device (Hindi or English). It uses the same four sentences as the Home banner (_Sita Devi wants 20 Litre Milk_, _RajuRampal Dairy can supply 23 Quintal Potato_, _... replied to your enquiry about Milk_, _... replied to your offer of Milk_) and their no-amount forms. Title: **New enquiry** or **New reply**.                                                                  |
| 5   | The link                | `/enquiries/<id>`. The worker opens only an address of **our own website**. If the person is not logged in, the website sends them to log in and then back (it already does this).                                                                                                                                                                                                                                                        |
| 6   | No images               | No image in an alert (the UI guide has no pictures, and it costs data).                                                                                                                                                                                                                                                                                                                                                                   |
| 7   | The devices             | A row per **device** (browser) in `push_subscriptions`: the person, the device address (`endpoint`, unique), the two keys, the language, the browser text (cut at 300), the dates. At most **5 devices per person**. The same device turned on by another person **moves** to that person.                                                                                                                                                |
| 8   | Shared phones           | On **logout** the website removes **this device** of the person from the server and from the browser. The next person on the phone does not get the first person's alerts.                                                                                                                                                                                                                                                                |
| 9   | On and Off              | The switch in My account is **per device**: On = this device is saved, Off = this device is removed (in the browser and on the server). The server never sends to a removed device.                                                                                                                                                                                                                                                       |
| 10  | The slim banner (owner) | On **Home**, one slim row (about 56 px, not a card) under the Enquiries banner: a small bell, **"Get alerts for enquiries and replies"**, a **Turn on** button and a **Not now** text button (44 px each). **Not now** hides it for **7 days**. It is **not shown** when the browser cannot do push, when the server has no keys, when this device is already on, or when the browser has **blocked** us. It is never shown to a visitor. |
| 11  | The browser prompt      | The browser's own Allow or Block question appears **only after** the person taps **Turn on** (here or in My account).                                                                                                                                                                                                                                                                                                                     |
| 12  | Never hurt the app      | The alert is sent **after** the data is saved, **in the background**, with a timeout of 5 seconds. A failure (the push service is slow or down, a wrong key) is logged and **ignored**: the enquiry or the reply still works and the answer of the API does not wait for it.                                                                                                                                                              |
| 13  | Dead devices            | The push service answers **404 or 410**: the subscription is **deleted** at once. Any other failure is logged and counted on the row (`lastFailureAt`); the row is kept.                                                                                                                                                                                                                                                                  |
| 14  | Limits                  | At most **20 alerts per person per hour** (against a flood). The enquiry limits of 3A already stop a person who sends too many. An alert has a `tag` (the enquiry id), so a second alert for the same enquiry **replaces** the first on the screen. The test alert: **3 per hour**.                                                                                                                                                       |
| 15  | Keys and secrets        | `VAPID_PUBLIC_KEY`, `VAPID_PRIVATE_KEY` and `VAPID_SUBJECT` are API settings (optional together: all three or none). The **private key is a secret**: only in the Render settings, never in Git, in chat or in a screenshot. The subject is an address that the push services can see, so a **project address** is better than a personal one (the owner chooses in S5).                                                                  |
| 16  | HTTPS and browsers      | Push works only on **HTTPS** (the live website, or `localhost` on a computer), **not** on the Wi-Fi address of `dev:lan`. v1 is for **Android Chrome and desktop browsers**. An iPhone is not offered the banner. Automatic tests use a fake of `web-push` (no real push in tests).                                                                                                                                                       |

**Not in this step:** an admin message to everybody, alerts for new matching stock or requirements, iPhone support (a web app manifest and Home Screen help), a list of past alerts inside the app, SMS and WhatsApp (Phase 4, only if justified).

---

## P3B-S1 — The data and the API

**Status:** Done  
**Depends on:** P3A (done)

**Story:** As a developer, I want a table of devices and a safe sender, so the two events can send alerts without any risk for the rest of the app.

**Tasks:**

1. New table `push_subscriptions` (decision 7) with `userId`, `endpoint` (unique, at most 500 letters), `p256dh`, `auth`, `language`, `userAgent`, `createdAt`, `lastSuccessAt`, `lastFailureAt`. A person cannot be deleted while they have devices (`Restrict`, like the other tables). One migration.
2. New optional settings `VAPID_PUBLIC_KEY`, `VAPID_PRIVATE_KEY`, `VAPID_SUBJECT`: all three or none (checked at start, with a clear message). `.env.example` and the README describe them. With none, push is off.
3. `GET /api/v1/push/config`: `{ enabled, publicKey }` (`publicKey` is empty when off). No login needed (the public key is public).
4. `POST /api/v1/push/subscriptions` (login): body = the browser's `endpoint` and `keys` (`p256dh`, `auth`) and `language` (`en` or `hi`). It **saves or updates by endpoint** (a device of another person moves to this person). The 6th device of a person: the **oldest is removed**. Answer 200 with `{ ok: true }`. Not when push is off (409 `PUSH_OFF`). Limit: 20 per person per hour.
5. `DELETE /api/v1/push/subscriptions` (login): body = `endpoint`. Removes **only my own** device (another person's endpoint: 200 and nothing changes, so nothing is leaked).
6. `POST /api/v1/push/test` (login): sends a test alert to **my** devices; 3 per hour; 409 `PUSH_OFF` when off; 409 `NO_DEVICE` when I have none.
7. The **sender** (`push.service.ts`): `sendToUser(userId, { title, body, url, tag })`. It sends to every device of the person, deletes a device on 404 or 410, saves `lastSuccessAt` or `lastFailureAt`, never throws, and has the 5-second timeout and the 20-per-hour cap. It is the only file that uses `web-push`.
8. Swagger (tag Push alerts, with "a help, not a promise") and the Postman folder.

**Done when:** tests pass (with a fake `web-push`) for: no login (401); validation (not https, too long, missing keys, wrong language); save and update by endpoint; another person's device moves; the 6th device removes the oldest; delete only my own; `config` when on and when off; the test alert sends to my devices only; 404 and 410 delete the device; another error keeps it and counts; a thrown error never escapes the sender; the hourly cap; the settings all-or-none; Swagger.

---

## P3B-S2 — The two events send alerts

**Status:** Done  
**Depends on:** P3B-S1

**Story:** As a business I want an alert when someone sends me an enquiry; as a sender I want an alert when I get a reply.

**Tasks:**

1. A small builder `pushText.ts`: from an enquiry and a language it makes the title and the body (decision 4). The same four sentences and the no-amount forms as the Home banner. Names, commodity and unit come from the **snapshot** (so they are right even later), in Hindi when the language is Hindi and the Hindi name exists.
2. After `createEnquiry` is saved: an alert **NEW_ENQUIRY** to the members of the receiver business (not the sender). After `respond` is saved: an alert **NEW_REPLY** to the sender (not the receiver). Both **in the background** (decision 12): the answer of the API is sent first or does not wait.
3. The link is `/enquiries/<id>` and the tag is `enquiry-<id>`. The sender of the alerts makes the text **for each device** in that device's language (a person may have an English phone and a Hindi one). A test checks that the six sentences are **exactly the sentences of the Home banner** in the locale files, so the two cannot drift apart.
4. Nothing is sent for a closed enquiry, for the person who did the action, or when push is off.

**Done when:** tests pass for: a new enquiry alerts the receiver business and not the sender; a reply alerts the sender and not the receiver; the four sentences and the no-amount forms in English and Hindi; the right link and tag; each device of the person gets it; a person with no device gets nothing; push off sends nothing; a failing or slow push service does not change the status or the body of the answer of the enquiry (also when the sender throws); closing sends nothing; the sender person with no business works.

---

## P3B-S3 — The website: the service worker and the switch logic

**Status:** Done  
**Depends on:** P3B-S1

**Story:** As a person I want to turn alerts on and off on my device, and a shared phone must not keep my alerts after I log out.

**Tasks:**

1. `frontend/public/sw.js`: handles only `push` (shows the alert: title, body, tag, the link in its data) and `notificationclick` (closes the alert, focuses a tab of our website and goes to the link, or opens it; **only our own address**). No cache and no `fetch` handler.
2. A small server call `POST /push/subscriptions/check` ("is this device saved for me?", changes nothing, added to S1's API) so the website shows **On only when alerts really go to this person**, and removes a device that stayed behind from somebody else.
3. A hook `usePush` (and a small module): what the browser supports (service worker, Push, Notification); what the server says (`/push/config`); the permission (`default`, `granted`, `denied`); whether **this device** is on. `turnOn()` registers the worker, asks the permission (only here), subscribes with the public key and saves the device on the server with the chosen language. `turnOff()` removes the device in the browser and on the server.
4. **Logout** logs the person out at once, and **in the background** removes this device (decision 8) with the **token of the person who left** (the login is already cleared), first on the server and then in the browser; a failure changes nothing. A login that **ends by itself** (after 7 days) does **not** remove the device: the person comes back because of an alert and logs in again. A device that stays behind is cleaned when the next person logs in on that phone (the check says it is not theirs).
5. A small `PushSync` (no screen) runs for a logged-in person: it checks the device as above, saves the keys and the language again when the device is theirs, and **updates the saved language when the language is changed**.
6. The worker is registered **only** when the person turns alerts on (or when this device was already on at start). Nothing changes for a person who never turns it on.

**Done when:** tests pass (with fakes of the browser parts) for: not supported; push off on the server; permission default, granted and denied; turn on saves the device with the language and registers the worker; the permission question is not asked before `turnOn`; turn off removes it in both places; logout removes the device and still logs out when that fails; the language change updates the server; the worker shows an alert with the link and the tag and opens only our own address on a tap (a test of `sw.js` with fake events).

---

## P3B-S4 — The screens: the slim banner and the My account switch

**Status:** Done (checked on an Android phone)  
**Depends on:** P3B-S3, `docs/UI_GUIDE.md`

**Story:** As a person I want to be asked once, simply, and to be able to change my mind.

**What the screens show:**

- **Home:** the **slim banner** of decision 10 (one row of about 56 px, soft green or white card style of the guide, not a big card; a small bell, one short line, **Turn on** and **Not now**). It goes under the Enquiries banner and above the active row. It follows the "hidden when" rules of decision 10. **Not now** saves the date in the browser for 7 days.
- **My account:** a row **Alerts** with a switch **On or Off** (like the switch of My business), the help line "Alerts for new enquiries and replies on this phone", a link **Send me a test alert**, and, when the browser has blocked us, a short help ("Alerts are blocked in your browser. Open the lock icon next to the address and allow notifications."). When the browser cannot do push, the row shows "This browser cannot show alerts." (no switch).
- Hindi texts. `docs/UI_GUIDE.md` has the banner and the row.

**Done when:** tests pass for: the banner shows only when allowed (supported, keys on the server, logged in, this device off, not blocked, not hidden); Turn on starts the flow and the banner goes away; Not now hides it for 7 days and it comes back after; no banner for a visitor; the banner is slim (one row, no list) and under the Enquiries banner; the My account row for each state (off, on, blocked, not supported, server off); the switch turns on and off; the test link and its answers (sent, no device, off, too many); Hindi. The owner has looked at it on a phone and finds the banner light.

---

## P3B-S5 — Wrap-up and going live

**Status:** Done. The owner turned the keys on in Render and tested on a real Android phone on the live website: the banner, the browser question, the test alert, an alert with Chrome closed for a new enquiry and for a reply, a tap opening the enquiry, and Off and logout stopping the alerts. All steps passed on a **Realme Narzo 50** (a budget Android phone with a battery saver, like many of our users have).  
**Depends on:** all above

**Tasks:**

1. A guide `docs/deployment/push-setup.md` in simple English: make the keys with one command, put the three settings in Render (**the private key only there**), use the address of the website for `VAPID_SUBJECT` (`https://commodity-marketplace-web.onrender.com`; it must start with `https://` or `mailto:`, and it is **not** a personal email), redeploy, check `GET /push/config` says `enabled: true`.
2. **Neon:** the migration of S1 (backup if you want, then `npm run db:deploy`) **before** the push.
3. A real test on an **Android phone with Chrome closed** on the live website: turn on, send an enquiry from another account, the alert comes, a tap opens the enquiry; a reply gives an alert to the sender; Off and logout stop it. Note the result and the phone model.
4. `docs/IMPLEMENTATION_PLAN.md` shows the status. The beta feedback decides if broadcast or iPhone support come next.

**Done when:** the real test above passes on at least one Android phone; the tests, lint, build and CI are green; the migration is on Neon; the keys are only in Render.
