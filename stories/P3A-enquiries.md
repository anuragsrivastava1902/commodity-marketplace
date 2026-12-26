# Step 3A — Unified enquiries and contact tracking

**Goal:** A buyer and a seller can reach each other **inside the app**, in both directions, with one record that both can see: a buyer on a **supply listing**, a seller on a **buyer requirement**. Also we count **who taps a phone number**, so we learn from the beta what people are really interested in.

**Source:** The Phase 3A document of the product manager, reviewed against the code, and `docs/IMPLEMENTATION_PLAN.md` → Phase 3A (read that section first; this file turns it into stories). Phase 3 (offers with a price, orders, delivery) is **not changed** and comes after this step.

**Before you start:** Phase 2 and the UI refresh are done. This step adds **new tables**. It does **not change** the `listings` or `buy_requirements` tables or any of their rules. It adds **a migration**, so before merging to `main`: take a backup of Neon, then run `npm run db:deploy` on Neon (`docs/deployment/`).

## The business rule (written on every API and screen)

**An enquiry is NOT an order, NOT an offer and NOT a purchase.** It reserves no stock, changes no quantity, has no price and creates no transaction. It only says "I am interested, this much, please reply".

## Decisions for this step

The items marked ★ were proposed by me. **The owner has said OK to all three** (decisions 2, 10 and 16).

| #   | Decision                | Choice                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                             |
| --- | ----------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 1   | One module              | New module `src/modules/enquiries/`. One table, one API, one set of pages for **both** directions. The `source type` is `SUPPLY` or `REQUIREMENT`.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                 |
| 2   | ★ Sender                | The sender is a **person**. Their **business** is saved too when they have one (a buyer does not need a business, decision 7 of Step 1.4). The receiver sees the **business name, phone and place first**, and "sent by (person)" in small text. With no business: the person's name and login phone.                                                                                                                                                                                                                                                                                                                                              |
| 3   | Receiver                | The **business** that owns the listing or requirement. Its owner sees the enquiry. Only the receiver can reply. Nobody else can read it: the API gives **404** (not 403), so the existence is not leaked.                                                                                                                                                                                                                                                                                                                                                                                                                                          |
| 4   | The source              | Two optional links (`listingId`, `requirementId`) with a database rule that **exactly one** is filled. Plus a **snapshot** taken when the enquiry is sent: commodity name (English and Hindi), unit, price per unit (or expected price), the place line, the receiver business name, the sender business name. The history never changes when the source is edited, sold or expired. Nothing is ever deleted.                                                                                                                                                                                                                                      |
| 5   | Who can be enquired     | Only a **public** source (the same visibility function and filter as the marketplace and the requirements list: Active, not past its end date, business and commodity on). Paused, Closed, Expired, Sold, Draft: refused (409 `SOURCE_NOT_OPEN`). **Not your own business** (409 `OWN_SOURCE`), checked on the server. A visitor must log in first.                                                                                                                                                                                                                                                                                                |
| 6   | Quantity                | **Optional** (changed in S11 after the owner tried it): a buyer can just ask ("is it available?") and a seller can offer without an amount. When it is given: more than 0, up to 3 decimals, in the commodity's unit, at most the same maximum as the listing fields; on a **supply listing** it cannot be more than the quantity **available now** (a check only: nothing is reserved). On a **requirement** a smaller or bigger number is allowed.                                                                                                                                                                                               |
| 7   | Message                 | Optional, at most 500 letters, trimmed.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                            |
| 8   | Duplicates              | The button is off while sending. The server allows **only one Pending enquiry** from the same person on the same source (409 `ENQUIRY_ALREADY_PENDING`, with the id of the old one). After it is Responded or Closed, a **new** one is allowed. The rule is a **database rule** (a partial unique index), so two clicks at the same moment still make only one.                                                                                                                                                                                                                                                                                    |
| 9   | Status and reply        | `PENDING` → the receiver writes **one reply** (at most 500 letters) → `RESPONDED`. **Either side** can Close (`CLOSED`, final). A closed enquiry cannot change. No thread, no chat. All rules in **one file** (`enquiryStatus.ts`) like `listingStatus.ts`.                                                                                                                                                                                                                                                                                                                                                                                        |
| 10  | ★ Phones                | The receiver sees the **sender's phone** (the business phone when there is a business, like on listings; else the person's login phone). The form says so before sending. The sender sees the receiver's phone as today (logged in only).                                                                                                                                                                                                                                                                                                                                                                                                          |
| 11  | No alerts yet           | No SMS, email or push. The receiver sees a **count of Pending received enquiries** on Home and My account (the same idea as the feedback count). Alerts come later only if the beta shows they are needed.                                                                                                                                                                                                                                                                                                                                                                                                                                         |
| 12  | The button              | On the **detail pages** of a listing and a requirement, next to the Call bar. **Not on the cards** (a card is one tap target; two buttons are crowded on a 360 px phone).                                                                                                                                                                                                                                                                                                                                                                                                                                                                          |
| 13  | Limits                  | At most 10 enquiries per person per hour and 20 per day (429). Lists are in pages (default 20, at most 50).                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                        |
| 14  | Contact tracking: what  | We save one row when a **logged-in person taps Call** on a listing, a requirement or a seller page: the person, the source, the time. **Nothing else**: no page views, no other behaviour.                                                                                                                                                                                                                                                                                                                                                                                                                                                         |
| 15  | Contact tracking: how   | One background call when the person taps. If it fails, **the call still opens**. The same person tapping the same number again within **10 minutes** counts once. A tap is **not** proof of a call.                                                                                                                                                                                                                                                                                                                                                                                                                                                |
| 16  | ★ Contact tracking: who | **Only the admin** sees taps: who tapped (name and phone) and whose number was tapped, and when. **Nobody else sees anything about taps**: no count and no note on the pages (changed by the owner after he tried it on a phone). So the privacy note of the app (before real businesses join) **must say** that taps on phone numbers are counted, and the keeping time is decided then (suggested: 12 months).                                                                                                                                                                                                                                   |
| 17  | Home shows enquiries    | The owner asked that a person sees enquiries **on the Home page**, without going to My account. Home gets **one slim banner** about the **newest thing that needs me** (it replaces the old "N enquiries wait" row of S6). It shows **nothing at all** when nothing needs me. A visitor sees nothing. After the owner tried a bigger card with 3 rows on a phone, it was **too tall and mixed up**, so it was cut down to one banner (see the note at the end of S9).                                                                                                                                                                              |
| 18  | What "needs me" means   | Two kinds. **NEEDS_REPLY:** an enquiry sent to my business that is still Pending. **HAS_REPLY:** an enquiry I sent that got a reply and that I have **not opened yet**. Closed enquiries never show. A reply older than **14 days** stops showing (a Pending enquiry waits as long as it is Pending).                                                                                                                                                                                                                                                                                                                                              |
| 19  | ★ "Seen" for replies    | To know that I have not opened a reply, one new column `senderSeenAt` is saved the **first time the sender opens** a Responded enquiry (one more migration, additive). Opening the enquiry from anywhere (Home, the list) clears it from Home. Nothing else counts as seen.                                                                                                                                                                                                                                                                                                                                                                        |
| 20  | Look and feel           | The banner must **tell the person something is waiting**, with the colours and sizes of `docs/UI_GUIDE.md` only (no new colour, no animation): a **soft amber** (`accent-soft`) one-row banner, at least 64 px high, with a **bell icon** in a white circle, a **round number badge** (solid `accent`, dark text) on the bell like a notification bubble, and a chevron.                                                                                                                                                                                                                                                                           |
| 21  | The sentence            | The banner says the **real sentence** about the newest item, and the **direction must be right**: an enquiry about **my stock** (a buyer asked): **"Sita Devi wants 20 Litre Milk"**; an enquiry about **my requirement** (a seller offers): **"RajuRampal Dairy can supply 23 Quintal Potato"**; a reply to my enquiry: **"Shree Dairy replied to your enquiry about Milk"**; a reply to my offer: **"Shree Dairy replied to your offer of Milk"**. Under it, one small line: what I must do (**Waiting for your reply** or **New reply**), how long ago, and **+N more** when there is more than one. No phone number (same rule as every card). |
| 22  | More than one           | The number badge is the **total** that needs me. With more than one, a tap opens **My enquiries** (the Received tab when something waits for my reply, else Sent). With exactly one, a tap opens **that enquiry**.                                                                                                                                                                                                                                                                                                                                                                                                                                 |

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
3. A row **My enquiries** in My account. The count of Pending received enquiries as a row on the Home page ("3 enquiries wait for your reply", a link to the Received tab; hidden for 0 and when it cannot load). The count is **not** on the My account row: that page would need one more request for everybody, and Home is where people arrive. (S9 replaces this plain count row with a banner that says the real sentence.)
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

## P3A-S9 — Home: the Enquiries banner

**Status:** Done in code, NOT checked on a phone  
**Depends on:** P3A-S8, `docs/UI_GUIDE.md`

**Story:** As a user, I want to see on Home, at once and in one clear sentence, that somebody is waiting for my reply, or that my enquiry got a reply, without opening My account.

**What Home shows (follows decisions 17 to 22 and `docs/UI_GUIDE.md`):**

- One **banner** right under the two action buttons, **above** the active row. Soft amber (`accent-soft`), at least 64 px high, one link: a bell in a white circle with the round number badge on it, the sentence of decision 21, a small line under it (**Waiting for your reply · 10 minutes ago · +2 more**), and a chevron.
- Nothing is shown for a visitor, when nothing needs me, or when the data cannot load (like every other part of Home). No animation, no new colour, no phone number. Hindi texts. It works at 360 px without sideways scroll, also with long names (they wrap).

**Tasks:**

1. `BellIcon` in `components/ui/icons.tsx`; the time text in `format/ago.ts` ("10 minutes ago", "yesterday"), English and Hindi.
2. `EnquiriesBanner` in `components/home/`, with the sentence for each of the four cases. It **replaces** the slim `EnquiryStrip` (deleted, with the `getEnquiryCounts` call).
3. The attention rows of S8 carry `sourceType` (SUPPLY or REQUIREMENT), so the sentence has the right direction.
4. `docs/UI_GUIDE.md`, part **Home**, has the banner. Stories index and plan have the new status.

**Done when:** tests pass for: no banner for a visitor, for 0 and when the request fails; the four sentences (including **"can supply"**, never "wants", for an offer on my requirement); the small line and the time; the number badge and "+N more"; one item opens that enquiry, several open the list (Received when something waits, else Sent); no list, no heading, no "See all" in the banner; no phone number; the banner is under the buttons and above the active row; a long name wraps; Hindi in both directions; the theme contrast tests (including primary-700 on accent-soft); the old strip is gone. The owner has looked at it on a phone (English and Hindi) and says it is easy to notice and not too big.

**What changed after the first try on a phone:** the first version was a bigger card with a title, a number, up to 3 white rows and a "See all" link. The owner found it (1) **too tall**: it pushed the categories and the deals down, and (2) **sometimes unclear**: it said "wants 23 Quintal" when the seller was in fact offering to supply. Fixes: one slim banner about the newest item, and the sentence follows who is asking.

---

## P3A-S10 — The enquiry page: a lighter, clearer design

**Status:** Done in code, NOT checked on a phone  
**Depends on:** P3A-S6, `docs/UI_GUIDE.md`. Added after the owner showed the page on a phone and brought a redesign brief from the product manager. The brief was **reviewed against the guide**: what fits was taken, the rest was left out (see the end of this story).

**Story:** As a person with an enquiry, I want a short, clear page where I see what it is about, who it is from, the message, and my one reply, with few boxes and no menu in the way.

**What the page shows (decisions made with the owner):**

1. **Header:** `← My enquiries` on the left and the language pill on the right (the same as the listing and requirement pages). The **bottom menu and the footer are hidden** on this page. The back link goes to the tab the person came from (Received or Sent).
2. **Summary card:** the commodity icon (round, the milk bottle for milk, else the grain) and the name on the left, the **status badge at the top right** (soft amber `Waiting`, soft green `Replied`, grey `Closed`). A small line says **what kind it is, in the right direction** (the same care as the Home banner): _Enquiry about your stock_, _Offer on your requirement_, _Your enquiry about their stock_, _Your offer on their requirement_. Then the amount (`23 Quintal`, full unit name) and **one short price line with a clear label**: _Listed price ₹52.5 / Litre_ (stock) or _Expected price ₹40 / Quintal_ (requirement), only when there is a price. (The old words "Price then" are gone, but the label stays, because this price belongs to the listing or the requirement and not to the offer.) Then a pin icon and the place. When the listing or requirement is not open any more, the small note stays.
3. **One card for the other side and the message:** a round icon (a store for a business, a person for a person), the **business name** in bold (the person's name when there is no business), and one muted line **`Pooja Sri · +91 7897942629`** (the person who sent it, and the phone). On the right a **Call** button (soft green, at least 44 px, a `tel:` link). A thin line. Then the message in a **soft grey bubble** with the time at the bottom right (`26 Dec, 6:22 pm`). With no message, only the time line.
4. **The reply of the other side** (when there is one) is a second small card, with the same bubble look and its time.
5. **"Your reply" card** (only for the receiver of a Pending enquiry; one reply only): **quick-reply chips** above a 3-line box, the placeholder `Write your reply...`, one muted line with the **(i) icon and `You can reply only once.` on the left and `0 / 500` on the right**, and a full-width **Send reply** button (the one solid green button of the page).
   - The chips depend on the direction: about **my stock** (a buyer asked): _Available today_, _Call me_, _Sold out_. About **my requirement** (a seller offers): _Yes, please send it_, _Call me_, _Not needed now_. English and Hindi, each at least 44 px, they wrap. A tap **puts the text in the box** (it is added after what is already there, within 500 letters); it **never sends**. The saved reply is in the language that was chosen when the chip was tapped.
6. **Close:** a **quiet text button** (muted, underlined, centered, 44 px) under the reply card, with the same "are you sure?" popup as now. It shows for a Pending or Replied enquiry (also for the sender), and not for a Closed one.
7. **The "not an order" line** is the last thing, small and muted, with the (i) icon.

**Tasks:**

1. `AppLayout`: the enquiry page has the back header (`← My enquiries`, to the Received or Sent tab) and no bottom menu and no footer. The cards in the lists and the Home banner pass the tab in the link state.
2. The snapshot of a new enquiry also saves the commodity **code** (so the milk icon is right). Old enquiries have no code and get the grain icon. No migration (the snapshot is JSON).
3. Rewrite `EnquiryDetail` as above. No new library and no new colour: `IconCircle`, `Pill`, the `line` border, the 12 px card, the icons of `icons.tsx`.
4. The texts in English and Hindi. `docs/UI_GUIDE.md` gets a part **Enquiry page**.

**Done when:** tests pass for: the header and no menu or footer; the back link to the right tab; the summary card (icon, status badge, kind line in all four directions, amount, labelled price, no price when there is none, place); the other side and the message in one card, with the `Call` link and the time; the person line only when there is a business; the reply card with chips for each direction, a chip filling and adding to the box (and never sending), the 500 limit, the (i) line and the counter, a single Send; no reply card for the sender or after a reply; the reply bubble; Close as a quiet button with the popup, also for the sender; the not-open note; Closed; a 404; Hindi; and the old words "Price then", "From" and "Sent by" are gone. The owner has looked at it on a phone (English and Hindi) and says it is lighter and clear.

**Taken from the product manager's brief:** the minimal header, no bottom menu and footer, the summary card with the badge at the top right, one card for the sender and the message with a Call button, the soft message bubble, the quick-reply chips, the 3-line box, the (i) info row, the quiet Close button, and the (i) disclaimer at the bottom.

**Left out on purpose:** `lucide-react` (we have our own icons, no download), `rounded-2xl`, slate colour names and hex colours (the guide has one set of colours and a test keeps pages from writing their own), the colour `#B45309` (ours is `accent-ink`, tested), and writing a new component outside the existing page. **Changed:** "Sent by" was not removed, because the business and the person are two different names; the price keeps a short label (see item 2); the kind of the enquiry (stock or requirement) stays visible; the chips follow the direction.

---

## P3A-S11 — The enquiry page like a chat, and the quantity is optional

**Status:** Done in code, NOT checked on a phone  
**Depends on:** P3A-S10. Added after the owner looked at the page of S10 on a phone and found it **confusing**: the seller's own message sat under the buyer's name (it looked like the buyer wrote it), the amount of the offer sat in the card of the requirement (it looked like the requirement's size), and the line "Your offer on their requirement" was far from the message. The owner also wanted to enquire **without a quantity**, and a chat layout like WhatsApp.

**Decisions made with the owner:**

1. The **quantity is optional**, on both sides (stock and requirement).
2. The page is a **small chat**: **my** messages on the **right** in soft green, **their** messages on the **left** in grey, each with a small name on top (**You** or the name). There is only one message and one reply, so it is not a real chat; after the reply the page says **"To talk more, please call."**, and a sender who waits sees **"Waiting for a reply. You can also call."**
3. **What the enquiry says is the first line of the first bubble**, not a line in a card: _You asked about 20 Litre_, _You can supply 23 Quintal_, _Sita Devi wants 20 Litre_, _RajuRampal Dairy can supply 23 Quintal_. With no amount: _You asked about this stock_, _You can supply this_, _Sita Devi asked about your stock_, _RajuRampal Dairy can supply this_.
4. The **summary card is about the post only**: the commodity, the status badge, **whose post it is** (_Your stock_, _Your requirement_, _Shree Dairy's stock_, _Anurag's requirement_), the labelled price and the place. **No amount** in it.
5. The header of the chat card (the business, the person and the phone, the **Call** button) stays above the bubbles, like the header of a WhatsApp chat.
6. The line **"An enquiry is not an order"** is **not** on this page any more. It stays on the form where the enquiry is sent, and on the list page.
7. The **place** keeps all its levels for now (the owner decided).

**Tasks (done):**

1. **Backend:** the `quantity` column may be empty (one more migration: `DROP NOT NULL`; the rule "above 0 when given" stays). The API accepts a missing quantity (a wrong one is still 400), skips the "more than available" check when it is missing, and answers `quantity: null` (also in the Home rows).
2. **Enquire form:** the quantity box says **optional** and may stay empty; nothing is sent for it then.
3. **Texts with no amount** on the Home banner (_asked about Milk_, _can supply Milk_) and on the list cards (only the commodity).
4. **The enquiry page** as above (`EnquiryDetail`), English and Hindi. `docs/UI_GUIDE.md`, part **Enquiry page**, is rewritten.

**Done when:** tests pass for: an enquiry with no quantity on both sides (API, database, lists, one enquiry, Home rows); a wrong quantity is still refused; the form with an empty quantity; the left and right bubbles for the sender and the receiver with the right names and first lines (with and without an amount, on stock and on requirement); whose post it is in all four cases; no amount in the summary card; the call lines; no "not an order" line on the page; Hindi. The owner has looked at it on a phone and says it is clear.

**Needs a migration on Neon** (`enquiry_quantity_optional`): run it **before** the push, as for every migration (see `docs/deployment/neon-postgresql-setup.md`).
