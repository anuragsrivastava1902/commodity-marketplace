# Step 3A — Unified enquiries and contact tracking

**Goal:** A buyer and a seller can reach each other **inside the app**, in both directions, with one record that both can see: a buyer on a **supply listing**, a seller on a **buyer requirement**. Also we count **who taps a phone number**, so we learn from the beta what people are really interested in.

**Source:** The Phase 3A document of the product manager, reviewed against the code, and `docs/IMPLEMENTATION_PLAN.md` → Phase 3A (read that section first; this file turns it into stories). Phase 3 (offers with a price, orders, delivery) is **not changed** and comes after this step.

**Before you start:** Phase 2 and the UI refresh are done. This step adds **new tables**. It does **not change** the `listings` or `buy_requirements` tables or any of their rules. It adds **a migration**, so before merging to `main`: take a backup of Neon, then run `npm run db:deploy` on Neon (`docs/deployment/`).

## The business rule (written on every API and screen)

**An enquiry is NOT an order, NOT an offer and NOT a purchase.** It reserves no stock, changes no quantity, has no price and creates no transaction. It only says "I am interested, this much, please reply".

## Decisions for this step

The items marked ★ were proposed by me. **The owner has said OK to all three** (decisions 2, 10 and 16).

| #   | Decision                | Choice                                                                                                                                                                                                                                                                                                                                                                                                                 |
| --- | ----------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 1   | One module              | New module `src/modules/enquiries/`. One table, one API, one set of pages for **both** directions. The `source type` is `SUPPLY` or `REQUIREMENT`.                                                                                                                                                                                                                                                                     |
| 2   | ★ Sender                | The sender is a **person**. Their **business** is saved too when they have one (a buyer does not need a business, decision 7 of Step 1.4). The receiver sees the **business name, phone and place first**, and "sent by (person)" in small text. With no business: the person's name and login phone.                                                                                                                  |
| 3   | Receiver                | The **business** that owns the listing or requirement. Its owner sees the enquiry. Only the receiver can reply. Nobody else can read it: the API gives **404** (not 403), so the existence is not leaked.                                                                                                                                                                                                              |
| 4   | The source              | Two optional links (`listingId`, `requirementId`) with a database rule that **exactly one** is filled. Plus a **snapshot** taken when the enquiry is sent: commodity name (English and Hindi), unit, price per unit (or expected price), the place line, the receiver business name, the sender business name. The history never changes when the source is edited, sold or expired. Nothing is ever deleted.          |
| 5   | Who can be enquired     | Only a **public** source (the same visibility function and filter as the marketplace and the requirements list: Active, not past its end date, business and commodity on). Paused, Closed, Expired, Sold, Draft: refused (409 `SOURCE_NOT_OPEN`). **Not your own business** (409 `OWN_SOURCE`), checked on the server. A visitor must log in first.                                                                    |
| 6   | Quantity                | More than 0, up to 3 decimals, in the commodity's unit, at most the same maximum as the listing fields. On a **supply listing** it cannot be more than the quantity **available now** (a check only: nothing is reserved). On a **requirement** (the seller says how much they can supply) a smaller or bigger number is allowed.                                                                                      |
| 7   | Message                 | Optional, at most 500 letters, trimmed.                                                                                                                                                                                                                                                                                                                                                                                |
| 8   | Duplicates              | The button is off while sending. The server allows **only one Pending enquiry** from the same person on the same source (409 `ENQUIRY_ALREADY_PENDING`, with the id of the old one). After it is Responded or Closed, a **new** one is allowed. The rule is a **database rule** (a partial unique index), so two clicks at the same moment still make only one.                                                        |
| 9   | Status and reply        | `PENDING` → the receiver writes **one reply** (at most 500 letters) → `RESPONDED`. **Either side** can Close (`CLOSED`, final). A closed enquiry cannot change. No thread, no chat. All rules in **one file** (`enquiryStatus.ts`) like `listingStatus.ts`.                                                                                                                                                            |
| 10  | ★ Phones                | The receiver sees the **sender's phone** (the business phone when there is a business, like on listings; else the person's login phone). The form says so before sending. The sender sees the receiver's phone as today (logged in only).                                                                                                                                                                              |
| 11  | No alerts yet           | No SMS, email or push. The receiver sees a **count of Pending received enquiries** on Home and My account (the same idea as the feedback count). Alerts come later only if the beta shows they are needed.                                                                                                                                                                                                             |
| 12  | The button              | On the **detail pages** of a listing and a requirement, next to the Call bar. **Not on the cards** (a card is one tap target; two buttons are crowded on a 360 px phone).                                                                                                                                                                                                                                              |
| 13  | Limits                  | At most 10 enquiries per person per hour and 20 per day (429). Lists are in pages (default 20, at most 50).                                                                                                                                                                                                                                                                                                            |
| 14  | Contact tracking: what  | We save one row when a **logged-in person taps Call** on a listing, a requirement or a seller page: the person, the source, the time. **Nothing else**: no page views, no other behaviour.                                                                                                                                                                                                                             |
| 15  | Contact tracking: how   | One background call when the person taps. If it fails, **the call still opens**. The same person tapping the same number again within **10 minutes** counts once. A tap is **not** proof of a call.                                                                                                                                                                                                                    |
| 16  | ★ Contact tracking: who | **Only the admin** sees taps: who tapped (name and phone) and whose number was tapped, and when. **Nobody else sees anything about taps**: no count and no note on the pages (changed by the owner after he tried it on a phone). So the privacy note of the app (before real businesses join) **must say** that taps on phone numbers are counted, and the keeping time is decided then (suggested: 12 months).       |
| 17  | Home shows enquiries    | The owner asked that a person sees enquiries **on the Home page**, without going to My account. Home gets one **Enquiries card** (it replaces the slim "N enquiries wait" row of S6). It shows only what **needs me**, at most **3 rows**, newest first, and **nothing at all** when there is nothing (no empty card). A visitor sees nothing.                                                                         |
| 18  | What "needs me" means   | Two kinds. **NEEDS_REPLY:** an enquiry sent to my business that is still Pending. **HAS_REPLY:** an enquiry I sent that got a reply and that I have **not opened yet**. Closed enquiries never show. A reply older than **14 days** stops showing (a Pending enquiry waits as long as it is Pending).                                                                                                                  |
| 19  | ★ "Seen" for replies    | To know that I have not opened a reply, one new column `senderSeenAt` is saved the **first time the sender opens** a Responded enquiry (one more migration, additive). Opening the enquiry from anywhere (Home, the list) clears it from Home. Nothing else counts as seen.                                                                                                                                            |
| 20  | Look and feel           | The card must **tell the person something is waiting**, with the colours and sizes of `docs/UI_GUIDE.md` only (no new colour, no animation): the card is **soft amber** (`accent-soft`) with dark brown text (`accent-ink`), a **bell icon** in a soft circle, the title **Enquiries** and a **round number badge** (solid `accent`, dark text) with the total, like a notification bubble. The rows inside are white. |
| 21  | Rows                    | One row = one link (min 44 px, 360 px phone first): a short line (**"Sita Devi wants 20 Litre Milk"** for NEEDS_REPLY, **"Shree Dairy replied about Milk"** for HAS_REPLY), a small badge (**Waiting for your reply** amber, **New reply** green), the time ("2 h ago", "yesterday") and a chevron. The row opens the enquiry. No phone number on the card (same rule as every card).                                  |
| 22  | More than 3             | A foot link **See all enquiries** opens My enquiries (on the Received tab when something waits for my reply, else Sent). It also shows the total ("See all 7").                                                                                                                                                                                                                                                        |

**Not in this step:** a price or a counter offer (Phase 3.1, 3.2), orders and stock changes (3.3, 3.4), delivery (3.5), history of deals (3.6), chat, SMS or WhatsApp alerts, blocking or reporting a sender, several people of one business reading the same inbox (waits for the staff step before Phase 3).

---

## P3A-S1 — Contact tracking: the data and the API

**Status:** Done (live on Neon and Render)  
**Depends on:** P1.7, P2.2, P2.5

**Story:** As the owner (admin), I want to know when a logged-in person taps a phone number, so I can see what people are interested in. Nobody else sees this.

**Tasks:**

1. New table `contact_taps`: id, `userId`, source (`listingId` or `requirementId` or `organisationId` for a seller page, exactly one), `createdAt`. Indexes for "taps of one source" and "taps of one person". One migration.
2. `POST /api/v1/contact-taps` (login needed): body = the source (`type` + `id`). Refuses a source the person cannot see (404). Counts **once per person and source in 10 minutes** (a second tap inside that time answers 200 and saves nothing). Answer is only `{ counted: true | false }`. Limit: 60 per person per hour (429).
3. `GET /api/v1/contact-taps` (**admin only**): newest first, pages, filters `type`, `from`, `to`; each row has the person (name, phone) and the source (commodity, business, place).
4. **No count for sellers or buyers.** Nothing about taps is added to any listing, requirement or seller answer, and there is no endpoint for owners (a test checks that no answer contains tap data). The admin list is the only place.
5. Swagger (tag Contact taps) and the Postman folder.

**Done when:** tests pass for: no login (401); a source that is hidden or does not exist (404); the same person within 10 minutes counts once, and again after 10 minutes; two people count twice; the admin list needs the admin role (403 for others); no owner endpoint exists and no listing, requirement or seller answer has tap data; the limit (429); the Swagger paths.

---

## P3A-S2 — Contact tracking: the website

**Status:** Done (checked on a phone and on the live site)  
**Depends on:** P3A-S1

**Story:** As a tester, I tap Call and the phone opens at once, as before and with nothing new on screen; as the admin, I can read who tapped whose number.

**Tasks:**

1. The Call bars of the listing page, the requirement page and the seller page (`DetailParts.tsx`, `PhoneBlock.tsx`) send the tap in the background (no waiting, errors ignored, no message to the person). The `tel:` link works exactly as before, also offline and also when the call to the server fails.
2. **No note and no count on the Call bars or the pages** (the owner decided that only the admin sees taps). The privacy note covers it (see decision 16 and S7).
3. Admin page `/admin/taps`: the list in pages with a filter (All, Stock, Requirement, Business page). Each card is small and has two clearly named parts side by side: **Who tapped** (name and phone) and **Whose number was tapped** (the business name and its phone), with the commodity and the time on the top line. A row **Phone taps** in the admin part of My account.

**Done when:** tests pass for: the tap request is sent once per tap; the link still has the right `tel:` address; a failing request changes nothing on screen; the admin page (list with "Who tapped" and "Whose number was tapped", empty, error, a normal user is refused); no tap text anywhere on the Call bar; Hindi; the owner has tried it on a phone.

---

## P3A-S3 — Enquiries: the data and the rules

**Status:** Done  
**Depends on:** the owner's OK on decisions 2 and 10 (given)

**Story:** As a developer, I want the enquiry tables and the rules in one place, so both directions use them and nothing can break them.

**Tasks:**

1. New table `enquiries`: id, `sourceType`, `listingId?`, `requirementId?`, `senderUserId`, `senderOrganisationId?`, `receiverOrganisationId`, `quantity` (Decimal 14,3), `message?`, `status`, `response?`, `respondedAt?`, `closedAt?`, `closedBy?`, the snapshot fields (decision 4), `createdAt`, `updatedAt`. No delete rules that remove history (`Restrict`).
2. Database rules in the migration: exactly one of `listingId`, `requirementId`; `sourceType` agrees with it; `quantity > 0`; a **partial unique index** on (`senderUserId`, source) where the status is `PENDING` (decision 8).
3. `enquiryStatus.ts`: the allowed changes in one file (decision 9), with its own tests.
4. `enquiries.access.ts`: "this person may see this enquiry" (the sender, or the owner of the receiver business) and "may reply" (only the receiver). Others get 404.
5. `enquiries.source.ts`: takes a source and says if it is open, whose it is, and what the snapshot is. It **reuses** the visibility functions of the marketplace and of the requirements (no second copy of the rule).

**Done when:** tests pass for: the database refuses two sources, no source, a wrong type, a quantity of 0, and two Pending enquiries from one person on one source (also when two are inserted at the same time); a new Pending is allowed after Responded or Closed; every allowed and every refused status change; the access function for the sender, the receiver, a third business and a person with no business; the source function for each state of a listing and a requirement.

---

## P3A-S4 — Enquiries: the API

**Status:** Done  
**Depends on:** P3A-S3

**Story:** As a buyer I want to enquire on a supply listing; as a seller I want to enquire on a buyer requirement; both of us want to see our enquiries and the reply.

**Tasks:**

1. `POST /api/v1/enquiries`: body = `source` (`type` + `id`), `quantity`, optional `message`. The sender comes from the login. Rules of decisions 5 to 8 and 13. 201 with the enquiry.
2. `GET /api/v1/enquiries?box=sent|received`: pages, optional `status`, newest first. Sent = sent by me. Received = to my business (a person with no business gets an empty list for `received`). Each row has the snapshot, the quantity, the status and the other side's business, phone and place (the phone as in decision 10).
3. `GET /api/v1/enquiries/:id`: one enquiry, if I am the sender or the receiver.
4. `POST /api/v1/enquiries/:id/respond`: the receiver writes the reply (1 to 500 letters); status becomes Responded; a second reply is refused (409 `ALREADY_RESPONDED`).
5. `POST /api/v1/enquiries/:id/close`: the sender or the receiver.
6. `GET /api/v1/enquiries/counts`: the number of **Pending received** enquiries (for the Home page). Nothing else is counted, to keep it simple.
7. Swagger (tag Enquiries, with the "not an order" text) and the Postman folder.

**Done when:** tests pass for: buyer to supplier; seller to buyer; the same code path for both; the Sent and Received lists show only mine, in the right tab; reply and close by the right and the wrong person (404); missing quantity, 0, too many decimals, more than available on a supply listing; an enquiry on my own listing or requirement (409); a visitor (401); a source that is paused, expired, sold, closed or hidden (409 or 404, as decided); a double click and two parallel requests (one 201, the other 409); a new enquiry after Responded or Closed; **history still readable and unchanged after the listing or requirement expires, is sold or closed, or is edited**; the limits (429); pages; the phone of the sender is not given to a third person; Swagger.

---

## P3A-S5 — Enquiries: the Enquiry form on the detail pages

**Status:** Done (checked on a phone)  
**Depends on:** P3A-S4

**Story:** As a buyer or a seller, I want to send an enquiry from the page I am looking at, in a few taps.

**Tasks:**

1. An **Enquire** button next to Call in the Call bar on the listing page and the requirement page (not on the cards, decision 12). The words follow the side: on a listing **Enquire**, on a requirement **I can supply**. A visitor sees only Log in, and after the login comes back to the same page. The owner of the post sees no button. Hindi texts.
2. A bottom sheet (the existing one) with: **quantity** (with the unit, and "available: N" on a listing), optional **message** (with a letter count), a line "Your phone number will be shown to them", and **Send**. Checks before sending: quantity required, above 0, not more than available.
3. The button is off while sending. After success: a thank-you with a link to My enquiries. Server refusals have clear texts: already pending (with a link to that enquiry), your own listing (the button is not shown to the owner), no longer open, too many tries.
4. A visitor who taps Enquire goes to the login page and comes back to the same page.

**Done when:** tests pass for: the form on a listing and on a requirement; the checks; success; each refusal text; the owner does not see the button; a visitor is sent to log in and back; double tap sends once; Hindi; the owner has tried it on a phone (360 px, English and Hindi).

---

## P3A-S6 — Enquiries: the Enquiries page and the counts

**Status:** Done (checked on a phone)  
**Depends on:** P3A-S4 (can run beside S5)

**Story:** As a business I want to see the enquiries I sent and received, read the reply, and answer or close them.

**Tasks:**

1. Page **My enquiries** (`/enquiries`, login needed) with two tabs **Sent** and **Received** (the grey pill tabs of the UI guide), filter by status, pages. A card shows: the other side (business first), the commodity, the quantity, the date, the status chip, and the first line of the message. A person with no business sees only Sent.
2. Page for **one enquiry** (`/enquiries/:id`): the snapshot (what it was about, at that time), the message, the reply, the other side's phone with a Call button, and for the receiver a **Reply** box (max 500 letters) and **Close**; for the sender **Close**. If the source is no longer open, a note "This listing is no longer open", and the history stays.
3. A row **My enquiries** in My account. The count of Pending received enquiries as a row on the Home page ("3 enquiries wait for your reply", a link to the Received tab; hidden for 0 and when it cannot load). The count is **not** on the My account row: that page would need one more request for everybody, and Home is where people arrive. (S9 replaces this slim row with a full Enquiries card.)
4. English and Hindi.

**Done when:** tests pass for: both tabs and the empty states; each card field; reply; close; a second reply is not offered; the note for a closed source; the counts; a person with no business (no tabs); an error with Try again; Hindi; the owner has tried it on a phone.

---

## P3A-S7 — Wrap-up and going live

**Status:** In progress. Open: the owner reads the Hindi texts; the privacy note (phone taps are counted) and the keeping time; the first real Neon backup. The migrations are on Neon and the code is live.  
**Depends on:** all above

**Tasks:**

1. Read all new texts in Hindi with the owner; check the page title, focus and tap sizes (44 px) of the new pages.
2. `docs/IMPLEMENTATION_PLAN.md`: mark Phase 3A Done; keep Phase 3 as it is; add the lessons if any.
3. **Neon:** take a backup (`docs/deployment/backup-and-recovery.md`), run `npm run db:deploy` on Neon **before** merging, then test on the live site.
4. Decide with the owner: the keeping time of contact taps and the privacy note, before real businesses join.

**Done when:** all tests, lint, build and CI are green; the migrations are on Neon; the owner has used both directions on the live beta; the plan shows the status.

---

## P3A-S8 — Home: what needs me (the API)

**Status:** Done  
**Depends on:** P3A-S4. Added after the owner asked for enquiries on the Home page. S7 stays open until S8 and S9 are done.

**Story:** As a business or a buyer, I want the server to tell me which enquiries need me, so Home can show them at once.

**Tasks:**

1. New column `senderSeenAt` (optional date) on `enquiries`, one additive migration. The old rows stay empty (their replies, if any, count as "not seen" but are older than 14 days or will be opened once; see decision 18).
2. In `getEnquiry` (and after a reply is read in any answer for the sender): when the **sender** opens an enquiry that is **Responded** and `senderSeenAt` is empty, save the time. It is saved once. The receiver opening it changes nothing.
3. New `GET /api/v1/enquiries/attention`: login needed. The answer is `{ total, needsReply, newReplies, items }`. `items` are at most **3**, newest event first (for NEEDS_REPLY the time it was sent, for HAS_REPLY the time of the reply), each with: `id`, `reason` (`NEEDS_REPLY` or `HAS_REPLY`), `at`, `quantity`, the commodity and unit (as saved in the snapshot), and the **other side's name** (the sender business, or the person when there is no business, for NEEDS_REPLY; the receiver business for HAS_REPLY). **No phone and no message text.** `total` counts all that need me, not only the 3.
4. A person with no business gets only HAS_REPLY. A visitor gets 401.
5. `GET /api/v1/enquiries/counts` is **removed** (the slim row that used it goes away in S9; nothing else uses it). Swagger and the Postman folder are updated.

**Done when:** tests pass for: a Pending enquiry sent to my business shows as NEEDS_REPLY, and not to anybody else; a reply to my enquiry shows as HAS_REPLY until I open it, then it is gone; the receiver opening it does not clear it; opening a Pending enquiry (no reply yet) does not set the time; Closed enquiries do not show; a reply older than 14 days does not show; the order (newest first), the limit of 3 and the right `total`; a person with no business; a visitor (401); no phone and no message in the answer; the other side's name for both reasons; the old counts address is not an endpoint any more (it is read as a bad id: 400); the migration rules; Swagger.

---

## P3A-S9 — Home: the Enquiries card

**Status:** Done in code, NOT checked on a phone  
**Depends on:** P3A-S8, `docs/UI_GUIDE.md`

**Story:** As a user, I want to see on Home that somebody is waiting for my reply, or that my enquiry got a reply, without opening My account.

**What Home shows (follows decisions 17 to 22 and `docs/UI_GUIDE.md`):**

- The **Enquiries card** sits right under the two action buttons (Sell stock, Post requirement), **above** the active row, because it is the one thing on Home that waits for a person.
- Soft amber card (`accent-soft`, dark brown `accent-ink` text, the normal card corner and shadow). In the top line: a **bell icon** in a soft circle, the title **Enquiries**, and on the right a **round number badge** (solid `accent`, dark text) with the total.
- Up to 3 white rows inside it. Each row is one link of at least 44 px: a line like **"Sita Devi wants 20 Litre Milk"** or **"Shree Dairy replied about Milk"**, a small badge (**Waiting for your reply** in amber, **New reply** in green), the time, and a chevron. No phone number.
- A foot link **See all enquiries** (or **See all 7** when there are more than 3).
- **Nothing is shown** for a visitor, when nothing needs me, or when the data cannot load (like every other part of Home). No animation, no sound, no new colour. Hindi texts. It works at 360 px without sideways scroll, also with long names (they wrap).

**Tasks:**

1. New `BellIcon` in `components/ui/icons.tsx`.
2. New `EnquiryCard` for Home (in `components/home/`), using the same quiet loading as the other Home parts. It **replaces** the slim `EnquiryStrip` (the strip and the `getEnquiryCounts` call are deleted).
3. The text of a row and the time ("2 h ago", "yesterday", a date after a week) in English and Hindi; a time helper in `format/` if there is none.
4. `docs/UI_GUIDE.md`, part **Home**: add this card (colour, icon, badge, rows). Stories index and the plan get the new status.

**Done when:** tests pass for: no card for a visitor, for 0, and when the request fails; one NEEDS_REPLY row and one HAS_REPLY row with the right words and badges; at most 3 rows and the right number on the badge; "See all" with the total; each row links to `/enquiries/:id`; the foot link goes to the Received tab when something waits for me, else to Sent; no phone number anywhere in the card; long names; Hindi; the card is above the active row; the old strip and the old counts call are gone; a test that no colour outside the theme is used (the existing theme test still passes). The owner has looked at it on a phone (English and Hindi) and says it is easy to notice.
