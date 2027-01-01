# UI refresh (one theme, direct to action)

**Goal:** Give the whole website **one look** and make it **direct to action**: the person opens the Marketplace and sees listings at once, with no big form on top. The look is clean, calm and easy to read outdoors, on a cheap phone, with one hand. This step changes **how things look and where things sit**, not what the website can do.

**When:** After Phase 2 (done). Part 1 (UI-S1 to UI-S4) is done first, the owner looks at it on a phone, then Part 2 (UI-S5, UI-S6). UI-S7 (the detail pages) was added after the owner looked at the pages.

**Source:** The owner's design brief (written with Gemini, kept as the source) and the owner's answers below. The older idea list for **My listings** is at the end.

## Design rules (from the brief)

1. **Listings first.** On the Marketplace the listings are above the fold. No large filter form pushes them down.
2. **Scan, do not read.** Badges, a bold price, icons and big buttons instead of long helper text and small links.
3. **One hand.** Every tap target is at least **44px** high (48px for the main buttons).
4. **Readable in sunlight.** High contrast, light mode, earthy green colours.
5. **Low bandwidth.** No photos, no web fonts, no icon library. Small inline SVG icons only.

## Colours and tokens (from the brief)

| Use             | Value                                                       |
| --------------- | ----------------------------------------------------------- |
| Page background | `#F8F9FA`                                                   |
| Card            | `#FFFFFF`, border `1px #E5E7EB`, corner radius `12px`       |
| Primary green   | `#15803D` (dark `#1B5E20`): main buttons, active tab, price |
| Soft green      | `#DCFCE7` (tinted buttons and badges)                       |
| Amber accent    | `#D97706` (small tags and highlights)                       |
| Text            | `#111827` (main), `#4B5563` and `#6B7280` (muted)           |
| Tap target      | at least 44px (48px for the main button)                    |

Contrast of every pair is checked (WCAG AA). `#6B7280` on white is only for small, not important text, and is checked.

## Decisions made with the owner

| #   | Question                            | Decision                                                                                                           |
| --- | ----------------------------------- | ------------------------------------------------------------------------------------------------------------------ |
| 1   | Thumbnail picture on a card         | **No photos.** A small inline SVG icon of the commodity (a default icon for any commodity) in a soft green circle. |
| 2   | Filter chips (Milk, Grains, ...)    | The chips show the **real commodities** from the server. We have no categories, so no "Grains" or "Vegetables".    |
| 3   | WhatsApp green and WhatsApp contact | **Not now.** Contact stays by phone (Call). WhatsApp is a possible later feature.                                  |
| 4   | The Sell tab and requirements       | The bottom bar keeps **4 items**. **Sell** opens a page with two tabs, **Listings** and **Requirements**.          |
| 5   | Specs on a card                     | The first **3** quality values, then "+ n more" (same as today), because quality values differ for each commodity. |
| 6   | Order of work                       | Part 1 first (theme, icons, menu, Marketplace, cards). The owner checks it. Then Part 2 (all other pages).         |
| 7   | Dark mode, animations, big pictures | **Not now.**                                                                                                       |

**Not in this step:** new features, new backend endpoints, photos, dark mode, animations, WhatsApp, categories of commodities.

---

# Part 1

## UI-S1 — The theme in one place

**Status:** Done (Part 1)

**Notes:** Tokens are in `frontend/src/index.css`; `docs/UI_GUIDE.md` is written with the contrast results; `src/theme.test.ts` checks every colour pair and that no screen writes its own colour. Amber is used only as a background with dark text (amber text fails AA). A new `edge` colour is used for the border of typing boxes (3:1). Other pages still use `border-line` on their own select boxes; that is for UI-S5.
**Depends on:** Phase 2 done

**Story:** As the owner, I want the look defined in one place, so that a change of colour is made once.

**Tasks:**

1. Put the colours above, the font (the phone's own font, no download), spacing, corner radius and shadow in the Tailwind theme (`index.css`) as named values (`primary`, `primary-soft`, `accent`, `surface`, `page`, `line`, `ink`, `muted`). No colour is written directly in a page.
2. Check the contrast of every text and background pair (at least AA) and the focus ring. Write the result in the notes.
3. Write `docs/UI_GUIDE.md` in simple English: colours, tap sizes, when to use a main button, a soft button and a link, and the card pattern.

**Done when:**

- Changing the main colour in one place changes the whole site.
- Contrast is checked and noted.
- Lint, typecheck, tests and build pass.

---

## UI-S2 — Icons and shared building blocks

**Status:** Done (Part 1)

**Notes:** `components/ui/icons.tsx`, `Pill`, `BottomSheet` (with tests for focus, Esc, tap outside, scrolling), soft button variant. Card/Button/ButtonLink keep their texts and roles.
**Depends on:** UI-S1

**Story:** As a developer, I want the same few blocks everywhere, so that every page looks the same.

**Tasks:**

1. One file of small inline SVG icons (home, store, plus-circle, user, filter, pin, check, phone, leaf, and a default commodity icon). Icons are decoration: hidden from screen readers, never the only way to understand something.
2. Update `Card`, `Button`, `ButtonLink` (main, soft green, secondary), `StatusBadge` and a new small `Pill` to the theme. Every button is at least 44px high.
3. A bottom sheet component (`BottomSheet`): opens from the bottom, covers at most the screen height, scrolls inside, has a title and a close button, traps the focus, closes with Esc and a tap outside, and keeps the action buttons fixed at the bottom. Tests for focus, Esc and scrolling.
4. Text, roles and labels do not change, except where a later story says so.

**Done when:**

- The blocks look right at 360px in English and Hindi, with no sideways scroll.
- No page has its own copy of a block.
- Tests, lint, typecheck and build pass.

---

## UI-S3 — Header and the bottom menu

**Status:** Done (Part 1)

**Notes:** 4 items with icons; a visitor sees Sell and Log in; Log out moved into My account (still asks first); Sell shows Listings | Requirements tabs on both pages; old addresses work. Tests: `Menu.test.tsx`, updated logout and route tests.
**Depends on:** UI-S2

**Story:** As a person on a phone, I want a short header and a clear bottom menu with icons, so that I always know where I am and cannot log out by mistake.

**Tasks:**

1. Header: the short name on the left, the language switch (**English | हिन्दी**) as a pill on the right. A small leaf icon next to the name.
2. Bottom menu with **4 items** and icons above short labels: **Home**, **Marketplace**, **Sell**, **My account** (a visitor sees **Log in** in place of My account). The active item is green with a line on top. Sell is slightly stronger (plus-circle icon).
3. **Log out** moves from the menu into **My account** (still with its "Are you sure" popup).
4. **Sell** opens a page with two tabs, **Listings** and **Requirements** (the tabs are kept in the address). The two pages `/listings` and `/requirements` stay as they are, inside these tabs. Old links and addresses keep working.
5. Tests for the menu in English and Hindi, for a visitor and a logged-in person. The menu must still fit at 360px in Hindi.

**Done when:**

- The menu has exactly 4 items and no Log out. Log out works from My account.
- A seller reaches listings and requirements from Sell in one tap.
- Tests, lint, typecheck and build pass.

---

## UI-S4 — The Marketplace: listings first, filters in a sheet, new cards

**Status:** Done (Part 1)

**Notes:** Chips + Filters (n) + bottom sheet for both tabs; same card pattern in Marketplace, My listings, My requirements and seller page. Clear filters in the sheet resets and closes it at once. Old filter tests were rewritten for the sheet.
**Depends on:** UI-S3

**Story:** As a buyer or a seller, I want to see listings (or requirements) at once, and to open the filters only when I need them.

**Tasks:**

1. Remove the page title "Marketplace" and the two-line help text. The two tabs **Available supply | Buyer requirements** sit right under the header and stay as they are (roles, keyboard, address). The page keeps a hidden title for screen readers.
2. A **filter bar** under the tabs: on the left a row of chips that scrolls sideways (**All** and the real commodities); on the right a **Filters** pill with a filter icon and a count, "Filters (2)", when filters are used. A chip chooses the commodity at once.
3. **Filters** opens the bottom sheet with: Commodity, the price boxes (lowest and highest, after a commodity is chosen) or, on the requirements tab, How often and At least this quantity, and the cascading Place boxes (State, District, Block, Village) with the short hint **"Stop at any level"**. Fixed at the bottom: **Clear filters** (secondary) and **Show results** (main). The filters are applied with **Show results**, and are kept in the address as today. Closing the sheet without it changes nothing.
4. A **new card** for supply: a commodity icon in a soft green circle; row 1 the commodity name and the **price in green** ("₹65 / L"); row 2 pills with the quantity and the first 3 quality values (+ n more); row 3 a pin icon with the place, then the seller; row 4 a full-width soft green button **View details →** (min 48px). The seller name stays a link to the seller page.
5. The **same card pattern** for a requirement (name and "needs 500 L · Daily", expected price in green, quality pills, place, buyer, **View details →**), and for the cards in My listings, My requirements and the seller page. No phone on a card, as before.
6. Loading, empty, error and Show more states keep working. At 360px the first listing is visible without scrolling, in English and in Hindi.
7. Update the tests (small changes of names and roles) and add tests for: the chips choose a commodity, the count on Filters, applying and clearing in the sheet, closing without applying, Hindi, and the "first listing above the fold" rule as far as a test can check it (no filter form before the list).

**Done when:**

- On the Marketplace there is no large form before the listings.
- All earlier behaviour (filters, paging, tabs, links, phone rules) still works and is tested.
- Tests, lint, typecheck and build pass.

---

## Check after Part 1 (owner)

**Not yet checked in a real browser at 360px** (the built-in browser could not reach the local servers); please look at it on a phone, in English and Hindi.

The owner looks at Part 1 on a phone (English and Hindi), and says what to change before Part 2. Real-browser notes for 360px are written here.

---

# Part 2

## UI-S5 — Apply to every other page

**Status:** Done in code, NOT checked in a real browser

**Notes:** All pages already use the theme, cards and buttons from S1 to S4. In this step: the main button is now 48px everywhere (soft and secondary 44px); every typing/select box uses the stronger `edge` border (a test guards this); the Home button is full width; `docs/UI_GUIDE.md` has a Forms part. The real-browser check per page (360px, tablet, desktop, English and Hindi) could not be done here, so that "Done when" point is still open for the owner.
**Depends on:** UI-S4 and the owner's check

**Story:** As a person using the website, I want every page to look like the Marketplace.

**Tasks:**

1. Go through the pages one by one: Home, one listing, one requirement, Login, Register, My account, My business, My listings, My requirements, Post stock, Post a requirement, the manage pages, the seller page and the admin pages.
2. On each page check 360px, a tablet and a desktop, in English and Hindi, and the loading, empty and error states. Forms keep one clear main button at the bottom.
3. The Post pages and the manage pages get the new buttons, pills and status badges. My listings may show the "My business" card and an Edit button in the card (only what works today).

**Done when:**

- Every page was checked in a real browser (a note per page).
- `README.md` and `docs/UI_GUIDE.md` are up to date. CI is green.

---

## UI-S6 — Features from the older layout idea (only if wanted)

**Status:** Part done (counts per status). The other three items were not chosen by the owner  
**Depends on:** UI-S5

**Story:** As a seller, I want counts per status and a quick way to pause a listing.

**Tasks (decide first, then split into stories with tests):**

1. Counts per status for My listings (a small backend answer, then chips like "Active (3)").
2. A "Pause" status for **listings** (requirements already have it): rules, what buyers see, texts.
3. A "More" menu on a card.
4. A WhatsApp contact option (decision 3; asked again for UI-S7 and the owner said not now).

**Decision of the owner:** only item 1 now (counts per status). Items 2, 3 and 4 are not wanted for now.

**Notes (item 1, done):** New `GET /listings/mine/counts` (login needed; every status is in the answer, zeros for a person with no business; tests in `listings.counts.test.ts`, API docs, Postman request). The finer choice in My listings is now chips with numbers: **All (n)**, **Drafts (n)**, **Active (n)** (Active includes Partly sold) and for Closed **Sold, Expired, Cancelled**. When the counts cannot be loaded, the chips work without numbers.

**Done when:** the owner decided which are wanted, and the wanted ones have their own stories.

---

## UI-S7 — The detail pages (one listing, one requirement)

**Status:** Done in code, NOT checked in a real browser  
**Depends on:** UI-S5. Asked by the owner after looking at the pages on a phone (a new design prompt, checked against the earlier decisions).

**Story:** As a person who opens one listing or one requirement, I want to see the price, quantity, place, last day and how to call at a glance, with the Call button always in reach.

**Decisions made with the owner:**

1. **No WhatsApp** for now (same as decision 3). A phone is only a Call button.
2. **The bottom menu is hidden** on these two pages. The header has **← Back** (to the same tab and filters) and the language pill. A fixed bar at the bottom has the **Call** button.
3. **The number is shown on the Call button** ("Call buyer" and the number under it). The separate "Phone:" line and the "View buyer / View seller" text links are gone: the whole buyer or seller card is one link (with a chevron).
4. **Both pages** (requirement and listing) get the same look.

**What the page shows:**

- Icon in a soft green circle, the name, and a short note (up to 40 characters, one line) as a green tag under the name. A longer note stays a paragraph.
- Price (green, bold) and quantity side by side with the **full unit name** ("quintal", not "q"; Hindi uses the Hindi unit name). Place and the last day each get a full-width row. The last day is in a soft amber badge, "Posted on" is small grey text below it.
- Quality shows as tags **only when there is something to show**. The "No quality needs were given" and "No quality details were given" texts are gone.
- The line "This is a requirement, not an order" stays (a rule of Step 2.5), at the bottom with an (i) icon.
- A visitor sees "Log in to see the phone number." and a **Log in** button in the bottom bar and comes back to the same page. The owner of the page sees **Manage** and no Call bar.

**Not taken from the design prompt (on purpose):**

- `lucide-react`: we do not add an icon library. New icons are inline SVG in `icons.tsx`.
- Fixed colours such as `#F8FAFC`: colours come from the theme tokens only.
- A photo of the crop: no photos (decision 1). The icon circle is used.
- A strict 2×2 grid: a long place does not fit in half a phone width, so Place and Last day have full-width rows.
- A thousands comma (`₹1,500`): the whole website shows `₹1500` for now. Changing it needs one decision for every page.

**Done when:** tests for the facts, the hidden menu, the Back button, the Call bar (logged in, visitor, owner), the hidden empty quality part and Hindi pass; the owner has looked at both pages on a phone.

---

## UI-S8 — The owner's pages (manage one listing, manage one requirement)

**Status:** Done in code, NOT checked in a real browser  
**Depends on:** UI-S7. Asked by the owner after looking at "My listing" on a phone (a new design prompt, checked against the earlier decisions).

**Story:** As a seller or buyer, I want my own listing or requirement page to look like the public detail page, so I see the facts and the history at a glance and my actions are always in reach.

**Decisions made with the owner:**

1. **No "Relist / Copy listing"** for now. A cancelled listing is final and has no action bar. The **← My listings** button in the header is the way back.
2. **Quality values that were filled in are always shown, also 0** (a seller must see that a value was saved). Only values that were not filled in are not shown. This is the same on every page.
3. **Both owner pages** get this look: `/listings/:id` and `/requirements/:id`.
4. **History wording:** "Created as Draft", "Marked Active", "Renewed", "Resumed", "Paused", "Cancelled", "Closed", "Expired", "Sold", "Partly sold" (English and Hindi), not "Draft to Active".

**What the pages show:**

- Header: **← My listings** (or **← My requirements**) and the language pill. No bottom menu on these pages.
- Hero card: icon, name, a short note as a tag, and the status badge (soft green Active, soft grey Draft and others, soft red Cancelled, no border). Price and quantity side by side with the full unit name; the village; the last day and the published date. When the listing is not open (Cancelled, Sold, Expired) the price and the day are muted and the day is not an amber badge.
- Quality as tags. The part is not shown when there is nothing.
- History as a vertical timeline: a dot per event (green Active or Sold, grey Draft, Paused, Expired, red Cancelled or Closed), a friendly title, and "date · name" on one line ("System" for the expiry job). The newest event is on top.
- A fixed bar at the bottom with the actions that the status allows. A Draft: **Publish** (full width) with **Edit** and **Cancel listing**. An Active listing: **Edit** and **Cancel listing**. A requirement: **Edit**, **Pause** or **Resume**, and **Close**. When there is no action (Cancelled, Sold, Expired) there is no bar. An Expired listing or requirement keeps its **renew** box in the card, because it needs a date.
- The Edit form is still inside the page (it has its own Cancel and Save buttons).

**Not taken from the design prompt (on purpose):** `lucide-react`, fixed colours such as `#F8FAFC`, `#FEF2F2` and `slate-200/80` (a new `danger-soft` colour is in the theme, checked for contrast), and `rounded-2xl` on only this page (cards keep one corner size everywhere).

**Done when:** tests for the facts, the badge colours, the timeline order, the friendly words, the bar for each status, the hidden menu and the Back button pass; the owner has looked at both pages on a phone.

---

## UI-S9 — The forms in cards (Post stock, Post a requirement, and their Edit forms)

**Status:** Done in code, NOT checked in a real browser  
**Depends on:** UI-S8. Asked by the owner after looking at the Post stock page on a phone (a product review).

**Story:** As a village seller or buyer, I want a short, clear form in a few small cards, so it is not tiring to fill and I know what to type.

**Decisions made with the owner:**

1. **The footer text is hidden** on pages that have a bar at the bottom (detail pages and form pages). The other pages keep it.
2. **The bottom bar is always fixed** (it is not hidden while the keyboard is open). This must be tried on a real phone: with the keyboard open the free screen is small.
3. **Both forms**, for both Post and Edit: listing (Post stock, Edit) and requirement (Post, Edit).
4. **A village that is already known** (the business village, or the saved place when editing) shows as one line with a **Change** button. When there is no village yet (a person with no business), the boxes are open.

**What the forms show:**

- Header: **← My listings** (or **← My requirements**) and the language pill. No bottom menu, no footer.
- "Selling as Anurag" (or "Buying as") is a small grey tag under the title, not a box. A person with no business still sees the business box (it needs to be filled), as a card.
- Three cards. Listing: **What are you selling?** (commodity, quantity and price side by side, quality), **Where is the stock?** (the village), **More details** (note, available until). Requirement: **What do you need?**, **Where do you need it?**, **More details** (valid until, note). The line "not an order" stays under the title.
- After a commodity is chosen, the labels show the unit: "Quantity (Litre)", "Price (₹ / Litre)". The quality part appears only then. There is no placeholder text before.
- Short helper texts: for the last day "Leave empty to keep it until you cancel."; a note counter (for example 5/500) shows only when the person types.
- The buttons (Save as draft and Save and publish, or Post requirement, or Save changes and Cancel) are in a bar fixed at the bottom. They are inside the form, so Enter and the checks work as before.

**Done when:** tests for the cards, the unit in the labels, the side by side boxes, the village line and Change (listing and requirement, create and edit), no placeholder, the counter, the bar, the hidden menu and footer, and Back pass; the owner has tried both forms on a phone with the keyboard open.

---

## UI-S10 — My listings and My requirements (the two list pages)

**Status:** Done in code, NOT checked in a real browser  
**Depends on:** UI-S9. Asked by the owner after looking at both pages on a phone.

**Story:** As a seller or buyer, I want the two list pages to look the same and be calm, so I can see many items on one screen and know what to tap.

**Decisions made with the owner:**

1. The whole card is the link, with a chevron on the right. The big **Open** button is gone.
2. **Open | Closed** are two tabs with a line under the open one.
3. The Post button keeps the full name with a plus icon: **+ Post stock**, **+ Post requirement**.
4. The **My business** link is removed from My listings (it is in My account).

**What the pages show:**

- **Listings | Requirements** is one grey pill; the open page is white. The only solid green button is Post.
- One card for both pages: icon and name, the status badge at the top right, then the amount and price (full unit name, `15 Litre · ₹50 / Litre`; `5 Quintal · One time`), the place, and one date. A closed listing shows only "Closed on".
- The chips of My listings are short (`All · 1`) and scroll without a scroll bar. The open chip is light green, not solid.
- My requirements: the quality needs are the only chips. The sentence "not an order" is at the end of the list with an info icon.

**Not taken:** exact hex colours and `rounded-2xl` (we use the colour tokens and the card radius of the other pages), the press animation (`active:scale`; a light tint is used), `+ Post` alone (too short to understand), body text under 16px.

**Done when:** tests for the card link, the closed date, the badge, the chips and the tabs pass; the owner has looked at both pages on a phone (English and Hindi).

---

## UI-S11 — The My business page

**Status:** Done in code, NOT checked in a real browser  
**Depends on:** UI-S9, UI-S10. Asked by the owner after looking at the page on a phone.

**Story:** As a seller or buyer, I want my business page to be short and clear, like my own profile, not one long form.

**Decisions made with the owner:**

1. The bottom menu and the footer are hidden **only while the form is open** (Edit, or setting up the first business). The summary card keeps the menu. The page tells the layout when its form is open.
2. A small round **Store icon** is next to the title, in the summary and in the form. There is no icon for each business type yet.

**What the form shows:**

- Header: **← My account** and the language pill. No menu, no footer.
- Three cards: **Business details** (name, type, mobile number), **Location**, **Status**.
- A saved village is one line with **Change**; a new business has the village boxes open.
- Status is a switch: "Business active", the helper line "If off, buyers cannot see your business.", and the word On or Off next to it (the colour is not the only sign). The status card is only for a business that already exists.
- Save and Cancel are in a bar fixed at the bottom. Save is greyed until something changes. A new business has only the main button.

**Not taken:** an icon for each business type (Dairy, Farmer...), hex colours (the colour tokens are used).

**Done when:** tests for the cards, the switch, the bar, the Back link and the hidden menu and footer pass; the owner has tried the page on a phone (English and Hindi).

---

## UI-S12 — The My account page

**Status:** Done in code, NOT checked in a real browser  
**Depends on:** UI-S11. Asked by the owner after looking at the page on a phone.

**Story:** As a user, I want My account to show who I am and let me go to my things in one tap, not an open form.

**Decisions made with the owner:**

1. The name is shown as a **profile header** (a round avatar with the first letter, the name, the mobile number). The box to change the name opens only after **Edit** (with Save and Cancel). The line "mobile number cannot be changed here" shows only then.
2. The links are **rows of one card**: My business, My listings, My requirements, each with an icon, a short line and a chevron. The admin links (Manage users, places, commodities) are rows in the same card, for admins only. Log out stays a separate button below.
3. Short help lines. My business: "Your shop details. Skip if you only buy." (the "skip" part tells a new buyer that a business is not needed). My requirements: "Manage what you want to buy." My listings is a new row, because My requirements was already here and both are also in the Sell tab.
4. The bottom menu stays (this is a main page).

**Not taken:** "Manage your shop & listings" for My business (that page has no listings; they are in Sell).

**Done when:** tests for the header, Edit and Cancel, Save closing the box, the rows (and the admin rows), and the menu pass; the owner has looked at it on a phone (English and Hindi).

---

## UI-S13 — The Marketplace page (browse)

**Status:** Done in code, NOT checked in a real browser  
**Depends on:** UI-S12. Asked by the owner after looking at the page on a phone.

**Story:** As a buyer or a seller in a village, I want the browse page to be calm and easy to read, so I find what I need without scrolling sideways.

**Decisions made with the owner:**

1. The tabs are a grey pill with the open one in white, and new simple names: **Goods for sale** | **Buyers want** (Hindi: बिक्री का माल | ख़रीदार चाहते हैं).
2. **Commodity chips:** All, the first three commodities, and the commodity that is chosen. They wrap (no sideways scroll). All others are in **Filters**. The Filters button is on its own on the right, with the count on the left.
3. The seller (or buyer) name in the card foot is **plain text**, not a link. The seller page opens from the listing page.
4. The same card for both tabs.

**What the card shows:** icon and name, the price in green with the full unit name (`₹65 / Litre`), the amount as plain text (`25 Litre available`; for a requirement `500 Litre · Daily`), at most two quality chips (the rest are on the details page), the place, one line `Until 31 Dec`, and a foot with the seller or buyer on the left and **View details →** (a text, no green bar) on the right. The whole card is one link. On a seller's own page the seller name is not repeated.

**Count:** `2 listings` or `2 requirements` (the total). Not "nearby": we do not filter by distance.

**Not taken:** "popular" commodities (we have no data; later it can be by number of open listings), a comma in prices (`₹1,000`; the other pages have none), hex colours, `rounded-2xl`, the press animation.

**Done when:** tests for the tabs, the chips, the count, the card (both tabs) and the seller page pass; the owner has looked at it on a phone (English and Hindi).

---

## UI-S14 — The Home page

**Status:** Done in code, NOT checked in a real browser  
**Depends on:** UI-S13. Asked by the owner after looking at the page on a phone.

**Story:** As a user, I want Home to say hello, let me act in one tap, and show me what is new, not a technical status card.

**Decisions made with the owner:**

1. The **Service status** card is removed completely (the card and its code). The backend keeps `/health`.
2. The deals part is called **Latest deals** (Hindi: ताज़ा सौदे) for everybody. It is not "Nearby": we do not filter by distance.
3. The four category icons are the first four commodities of the list that are switched on, so a new commodity appears by itself. "Grain" is not a commodity here (Wheat and Rice are separate).

**What Home shows:**

- A greeting as the page title: `Namaste, Anurag`, and the village of the business in a small pill (only when there is a business). A visitor sees `Namaste!` and one line of help. The big app name under the top bar is gone.
- Two buttons side by side: **Sell stock** (solid) and **Post requirement** (outlined). A visitor goes to the login first.
- **A row for what is active** (only when I have an Active listing or requirement): `Your active post: Potato · 5 Quintal` for one, `You have 2 active posts` for more, with a chevron.
- **Categories:** four round icons that open the marketplace for that commodity.
- **Latest deals:** the 3 newest of stock and requirements together, with a green **Stock** or amber **Requirement** badge, the amount and price with the full unit name, and the village; the whole card is a link. **See all** goes to the marketplace.
- Every part that needs data hides itself when it cannot load; the page never shows an error for it.

**Not taken:** "Nearby" (see above), hex colours, `rounded-2xl`, the press animation.

**Done when:** tests for the greeting, the buttons, the categories, the deals (order, badges, one part failing), the active row and Hindi pass; the owner has looked at it on a phone (English and Hindi).

---

## UI-S15 — Place in the Filters sheet

**Status:** Done in code, NOT checked in a real browser  
**Depends on:** UI-S13. Asked by the owner after looking at the Filters sheet on a phone.

**Story:** As a buyer or a seller, I want to filter by my own area in one tap, not by four boxes.

**Decisions made with the owner:**

1. The sheet opens on **All areas**. It does not narrow the list by itself (a page that was showing everything must not change just because the sheet was opened).
2. A person whose place we do not know (a visitor, or no business yet) sees only **All areas** and the link.
3. The chosen pill is light green with a green border (not solid), so **Show results** stays the only solid green button.

**What the Place part shows:**

- Pills: **My village | My block | My district | All areas** (Hindi: मेरा गाँव | मेरा ब्लॉक | मेरा ज़िला | सभी जगह), at least 44px high. The first three come from the village of my business (its block and district).
- A link **Choose another place** opens the four boxes (State, District, Block, Village; any level). If the place that is chosen is not one of the pills (another village, a state), the boxes are open and no pill is pressed.
- The same part is used in both tabs (Goods for sale and Buyers want).

**Not taken:** "My block" chosen by default (see 1), the link text "Choose another village" (the boxes can stop at a block or a district, so "place" is right).

**Done when:** tests for a visitor, a business owner (one tap picks the block and the filter is sent), a place that is not a pill, and Hindi pass; the owner has tried the sheet on a phone (English and Hindi).

---

## UI-S16 — Green for sale, amber wanted

**Status:** Done in code, NOT checked in a real browser  
**Depends on:** UI-S15. Asked by the owner after users said they could not tell a stock post from a requirement. The product manager sent a colour plan; we kept the idea and changed the details to fit our guide.

**Story:** As a user, I want to see at once if a post is for sale or wanted.

**Decisions made with the owner:**

1. The words are **For sale** and **Wanted** (Hindi: बिक्री के लिए, चाहिए) on every card, detail page and enquiry. They match the tab names. Home no longer says Stock and Requirement.
2. **Amber means a requirement and nothing else.** The Waiting status, the last-day badges and the Enquiries banner on Home are no longer amber.

**What was done:**

- One helper (`typeTheme`) gives each kind its look, so the pages do not repeat classes.
- Stock: round green icon. Requirement: rounded-square amber icon. The shape is different on purpose, so colour is never the only sign.
- Both marketplace tabs and both Sell tabs have a dot and the text colour of their kind.
- Cards: a For sale or Wanted label at the top, price and "View details" in the colour of the kind. Cards stay white.
- Enquiry page: the icon, the label and **my bubble** have the colour of the post. The header sentence says it plainly: _Shree Dairy is selling_ or _Shree Dairy wants to buy_. Call and the other person's bubble stay as they were.
- My enquiries list, the four detail pages and the latest deals on Home have the same look.
- Post buttons: **Post requirement** is amber (solid on My requirements, soft on the tab, outlined on Home). **Post stock** is green.

**Not taken:** the hex colours of the plan (we use our colour names; the amber text is `accent-ink`, which is easier to read in sunlight), `lucide-react`, `slate` classes, 14 to 15px text, a "Wanted" label on requirements only (both kinds have a label, because "no label" is not a sign).

**Done when:** tests for the icon shapes, the labels in English and Hindi, the tabs, the cards, the enquiry page (icon and bubble), the grey Waiting status and the amber Post button pass; the owner has looked at it on a phone (English and Hindi), in sunlight if possible.

---

## UI-S17 — Common controls are neutral

**Status:** Done in code, NOT checked in a real browser  
**Depends on:** UI-S16. Asked by the owner: green was doing two jobs (For sale and common controls), so a green chip sat under the amber Buyers want tab.

**Story:** As a user, I want green to mean only "for sale" and amber to mean only "wanted".

**What was done (colours only, no change of layout or spacing):**

- The language pill, the chosen chip (All, commodities, My listings status chips), the Back links and the Place pills are dark (`ink`), not green.
- The Filters button, the Open / Closed underline are neutral too (same collision, same fix; the owner's list named the main ones and we followed the same rule).
- My enquiries: the status chips and Previous / Next are neutral, and the **Replied** label is a filled grey (green looked like For sale).
- The icon of a seller, a buyer or the other business is a grey circle, not green. The same for the rows of My account, the avatar with the first letter, the Alerts row and the business icon on My business. Only **My listings** (green circle) and **My requirements** (amber square) keep the colour of their kind.
- The small icons before price, quantity, place and dates are grey.

**Kept:** green for the logo, the active item of the bottom menu, Call, the Save and Send buttons and the focus ring, and for everything of For sale; amber for everything of Wanted.

**Not taken:** the hex colours of the request (we use `ink`, `line`, `muted` and `subtle`, which are the same slate-grey idea and already pass the contrast tests).

**Not changed on purpose:** the green "Active" badge of a listing or a requirement and the other outlined green buttons (Try again, Ask seller, Cancel), the round icons of the four categories on Home (they open the Goods for sale tab, so green fits). The Active badge and the green outlined buttons can sit under an amber tab: to be decided after the phone check.

**Done when:** tests for the dark language pill, the dark chips, the grey seller icon, the grey fact icons and the dark Back link pass; the owner has looked at it on a phone (English and Hindi).

---

## UI-S18 — All categories on Home

**Status:** Done in code, NOT checked in a real browser  
**Depends on:** UI-S14, UI-S17. Asked by the owner: the list of commodities will grow to 8 or 9.

**Story:** As a user, I want to see all commodities without a long list on Home.

**What was done:**

- The row keeps the **first four** commodities (the list has no "popular" data, so it is the first four of the list).
- When there are more than four, **All →** (Hindi: सभी →) is at the right of the heading, in dark text (neutral control). It opens the same bottom sheet we use for Filters, with the **×** button, and every commodity in a grid of **three** columns. A tap closes the sheet and opens the marketplace for that commodity (`/marketplace?commodity=<id>`).
- With four or fewer, there is no All button.
- The space under the heading is smaller, and **Post requirement** on Home is solid amber.
- **The active row** (You have 2 active posts) has a small line under it when there are two or more posts: `1 for sale · 1 wanted` (Hindi: `1 बिक्री के लिए · 1 चाहिए`), with the same round green and square amber marks as the labels. A kind with none is left out. With one post there is no line (the name says it). The link is the same as before.

- **Commodity icons** (owner's choice: draw them ourselves): milk, wheat, garlic, potato, mustard, rice, maize (Makka), chickpea (Chana), lentil (Daal), ghee and jaggery, all in the same line style as the milk icon. They are drawn for this project: no icon library, no download, no licence. They are picked by the commodity code (MAKKA, MAIZE and CORN are the same icon; DAAL, DAL and LENTIL too). A commodity with no icon yet (one the admin adds later) shows the grain icon.

**Not taken:** `rounded-t-3xl` and hex colours (the sheet is our usual sheet with the usual corner), downloaded icon sets (Tabler is MIT and would have been free, but it has no garlic, potato or mustard), the address uses the commodity id, not a slug (we have no slug).

**Done when:** tests for the All button (shown and hidden), the grid, the tap, the close button and Hindi pass; the owner has looked at it on a phone.

---

## Older idea list (for My listings)

Kept from the first layout suggestion. Only the look is part of this step.

- A logo icon next to the name; the price big and green; small icons before the quantity, the place and the date; status as a coloured chip; an Edit button inside the card; a "My business" card at the bottom of My listings.
- Needs new features first (so they are in UI-S6): Paused, counts, a More menu.
- Needs care: our first screen is a **360px phone**; three buttons in a card do not fit, especially in Hindi, so they stack. Tap targets stay at least 44px and nothing scrolls sideways.
