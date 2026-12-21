# UI refresh (one theme for the whole website)

**Goal:** Give the whole website **one look**: one set of colours, fonts, spacing, cards, buttons and icons, applied to **every page in one go**. Today every page works, but the look is plain and was built page by page. This step changes **how things look**, not what they do.

**When:** After Phase 2 (the features), so that the new Phase 2 pages are included and we do not redo them. It is not tied to a phase number. If the owner wants it earlier, it can move.

**Why not now, and why not one page only:** One page in a new style next to the other pages in the old style looks worse than all pages in the old style. A new look also needs choices (colours, fonts) that should be made once.

**Source:** A suggested layout for **My listings** that the owner received (kept as an idea list below, not as a final design).

## Ideas from the suggested "My listings" layout

Good to keep (they only change the look and use data we already have):

- A logo icon next to the name in the header.
- The **price big and green** on a listing card, with a small icon before the quantity, the place and the date ("Posted 20 Dec").
- Status shown as a coloured chip (we already have a status badge).
- An **Edit** button inside the card, and a clear "View details" link.
- A **My business** card at the bottom of My listings, with an icon and one line of help text.
- Rounded cards with a soft shadow, and a calm light background.

Needs **new features first** (so they are NOT part of this step, they belong to a feature story):

- **Pause / Paused / Inactive:** we have no "paused" status (we have Draft, Active, Partly sold, Sold, Expired, Cancelled). This needs a status rule, backend, tests and text. Decide in a later step if buyers need it.
- **Counts** (Total, Active, Inactive, and "Active (3)" on the chips): this needs a small backend answer that gives the count per status.
- **More** menu on a card: decide first what goes in it.

Needs **care** (the suggestion was drawn for a wide screen):

- Our first target is a **360px phone**. Three stat cards in a row and three buttons in a card (Edit, Pause, More) do not fit, especially in Hindi, where words are longer. On a phone they must stack or scroll.
- Tap targets stay at least **44px**, text stays readable, and nothing scrolls sideways.

## Decisions to make at the start of this step (not now)

| #   | Question           | Note                                                                                                                  |
| --- | ------------------ | --------------------------------------------------------------------------------------------------------------------- |
| 1   | The theme          | Colours (we have a green now), the font, and how rounded and how "soft" it feels. Pick one reference and stay on it.  |
| 2   | Icons              | Small inline SVG icons made by us (no new library) or a small icon library. Default: inline SVG, to keep pages light. |
| 3   | Logo               | We do not have one. A simple leaf icon or a name only.                                                                |
| 4   | Dark mode          | Not now.                                                                                                              |
| 5   | Low-bandwidth care | No big images or web fonts that slow a village phone. Use the system font or one small font file.                     |

**Not in this step:** new features, new pages, new backend endpoints, a dark theme, animations, and pictures of products.

---

## UI-S1 — The theme (colours, font, spacing) in one place

**Status:** To Do  
**Depends on:** Phase 2 done, and the decisions above

**Story:** As the owner, I want the look of the website defined in one place, so that a change of colour or font is made once.

**Tasks:**

1. Put the colours, font, spacing, corner radius and shadow in the Tailwind theme (`index.css`), as named values (for example `primary`, `surface`, `muted`). No colour is written directly in a page.
2. Check the contrast of every text and background pair (at least the WCAG AA level) and the focus ring.
3. Write one short page `docs/UI_GUIDE.md` in simple English: the colours, the font, when to use which button, and the card pattern.

**Done when:**

- Changing the main colour in one place changes the whole site.
- Contrast is checked and noted.
- Lint, typecheck, tests and build pass.

---

## UI-S2 — Shared building blocks and icons

**Status:** To Do  
**Depends on:** UI-S1

**Story:** As a developer, I want the same few building blocks everywhere (header, menu, card, button, chip, status badge, icon), so that every page looks the same.

**Tasks:**

1. A small set of icons as inline SVG (box, place, calendar, check, pencil, store, phone, leaf) in one file. Icons are **decoration**: they are hidden from screen readers and never the only way to understand something.
2. Update `Card`, `Button`, `ButtonLink`, `StatusBadge`, the header (with the logo) and the bottom menu to the theme.
3. A reusable `ListingCard` pattern (commodity, big price, quantity, place, date, status chip) used by **My listings** and the **Marketplace**.
4. Tests keep passing. Text, roles and labels do not change, so the tests need only small changes.

**Done when:**

- The blocks look right at 360px in English and Hindi, with no sideways scroll and tap targets of at least 44px.
- No page has its own copy of a block.

---

## UI-S3 — Apply to every page

**Status:** To Do  
**Depends on:** UI-S2

**Story:** As a person using the website, I want every page to look like it belongs to the same website.

**Tasks:**

1. Go through the pages one by one: Home, Marketplace, one listing, Login, Register, My account, My business, My listings, Post stock, the listing page, the seller page and the admin pages (users, places, commodities).
2. On each page check the 360px phone, a tablet and a desktop, in English and in Hindi, and the loading, empty and error states.
3. The My listings page may get the "My business" card and the Edit button in the card (only what works today).

**Done when:**

- Every page was checked in the real browser (a screenshot or a note per page).
- The README and `docs/UI_GUIDE.md` are up to date.
- CI is green.

---

## UI-S4 — Features from the suggested layout (only if wanted)

**Status:** To Do (optional)  
**Depends on:** UI-S3

**Story:** As a seller, I want to see how many listings I have in each status and to pause a listing, so that I can manage my stock faster.

**Tasks (decide first, then split into stories with tests):**

1. Counts per status for My listings (a small backend answer, then the chips "Active (3)").
2. A "Pause" status: the rules, what buyers see, and the text.
3. A "More" menu on a card.

**Done when:** the owner decided which of these are wanted, and the wanted ones have their own stories.
