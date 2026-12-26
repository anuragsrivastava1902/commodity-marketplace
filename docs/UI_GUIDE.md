# UI guide

This page tells how the website should look. Keep it simple: **one thing to do per screen, big buttons, few words.**

## Where the look is set

All colours, the font, the card corner and the card shadow are written **once**, in `frontend/src/index.css` (the `@theme` part). A screen never writes a colour of its own (a test checks this). To change the main colour of the whole site, change `primary-600` and `primary-700` there.

## Colours

| Name                         | Colour                | Use                                                       |
| ---------------------------- | --------------------- | --------------------------------------------------------- |
| `primary-600`                | `#15803D`             | Main buttons, the price, the active menu item             |
| `primary-700`                | `#1B5E20`             | Dark green text, hover                                    |
| `primary-100`                | `#DCFCE7`             | Soft green: icon circle, soft button, green pill          |
| `primary-50`                 | `#F0FDF4`             | Very light green on hover                                 |
| `accent`                     | `#D97706`             | Small tags only. **Only as a background, with dark text** |
| `accent-soft` / `accent-ink` | `#FEF3C7` / `#92400E` | Soft amber tag with dark brown text                       |
| `ink`                        | `#111827`             | Normal text                                               |
| `muted`                      | `#4B5563`             | Help text                                                 |
| `subtle`                     | `#6B7280`             | Small hints                                               |
| `page`                       | `#F8F9FA`             | Page background                                           |
| `surface`                    | `#FFFFFF`             | Cards, header, menu                                       |
| `line`                       | `#E5E7EB`             | Thin border of a card                                     |
| `edge`                       | `#8B929D`             | Border of a box where a person types or taps              |
| `danger`                     | `#B91C1C`             | Errors                                                    |

## Is the text easy to read? (contrast)

We checked every pair (WCAG AA: 4.5 to 1 for text, 3 to 1 for the border of a box). A test (`src/theme.test.ts`) keeps this true.

| Pair                                     | Result                                                                                          |
| ---------------------------------------- | ----------------------------------------------------------------------------------------------- |
| Dark text on page and on cards           | 16.8 to 1, good                                                                                 |
| Muted text on page                       | 7.2 to 1, good                                                                                  |
| Subtle text on white / on page           | 4.8 / 4.6 to 1, good                                                                            |
| White on a main (green) button           | 5.0 to 1, good                                                                                  |
| Green price on a card                    | 5.0 to 1, good                                                                                  |
| Green text on soft green                 | 4.6 to 1 (dark green 7.2), good                                                                 |
| Dark text on amber                       | 5.6 to 1, good                                                                                  |
| Amber **as text** on white               | 3.2 to 1, **fails**, so amber is never used as text                                             |
| Border of a typing box (`edge`) on white | 3.1 to 1, good                                                                                  |
| Thin card border (`line`)                | about 1.2 to 1: fine, it is only decoration, the card is also separated by space and background |
| Focus ring (3px green outline)           | same green as the main button, 5.0 to 1, good                                                   |

## Sizes

- Every button, link and menu item that can be tapped is **at least 44px** high. The **main button is 48px**. The soft and secondary buttons are 44px (a soft button on a card is 48px).
- Cards have a 12px corner, a thin border and a very light shadow.
- The font is the phone's own font (no download). Hindi uses Noto Sans Devanagari when the phone has it.
- No dark mode, no animation and no big pictures. A small icon in a soft green circle is the only picture.

## Which button?

- **Main** (solid green): the one action of the screen, for example _Show results_, _Save_.
- **Soft** (soft green): an action on a card, for example _View details_.
- **Secondary** (white with a green border): the second choice, for example _Clear filters_, _Try again_.
- **Link** (green underlined text): inside a sentence or a small extra, for example the seller name.

## The card pattern

1. Icon in a soft green circle, the name, and the price in green on the right.
2. Small pills: quantity, then the first 3 quality values, then "+ n more".
3. A pin icon with the place, then the seller or buyer.
4. One full-width soft button at the bottom.

Never show a phone number on a card. It is only on the detail page, after log in.

## Menu

Four items at the bottom: **Home, Marketplace, Sell, My account** (a visitor sees **Log in** instead of My account). Log out is inside My account. The active item is green with a line on top. Sell has two tabs: **Listings** and **Requirements**.

## My listings

Open and Closed are two buttons. Inside each, round chips show the number in each status, for example **Drafts (1)**. A chip works also when the number cannot be loaded.

## Detail pages (one listing, one requirement)

- No bottom menu. The header has **← Back** and the language pill. A bar fixed at the bottom has one big **Call** button with the number on it (a visitor sees **Log in** there).
- Top card: icon, name, a short note as a tag, then price and quantity side by side (full unit name), then the place, then the last day in a soft amber badge.
- Quality shows as tags, and only when there is something to show. No "nothing given" texts.
- The buyer or seller is one card that is a link to their page, with a chevron.
- "This is a requirement, not an order" stays, at the bottom, small, with an (i) icon.
- No WhatsApp for now.

## The owner's pages (manage one listing or one requirement)

- Same look as the public detail page: **← My listings** in the header, no bottom menu, hero card with the status badge, quality tags, then **History** as a timeline.
- Status badges are soft and have no border: green for Active, grey for Draft and others, soft red (`danger-soft`) for Cancelled.
- When the item is not open (Cancelled, Sold, Expired), the price and the day are muted.
- A quality value that was filled in is shown, also 0.
- History: newest on top, one dot per event (green, grey or red), friendly words ("Marked Active") and "date · name" on one line.
- A fixed bar at the bottom has the actions of the status (for example **Edit** and **Cancel listing**). There is no bar when nothing can be done.

## Icons

All icons are in `frontend/src/components/ui/icons.tsx`. They are only decoration (hidden from screen readers), so a text is always next to them. A commodity that has no icon of its own gets the default grain icon.

## Forms

A long form is split into **small cards** (for example What are you selling? / Where is the stock? / More details). The buttons are in a **bar fixed at the bottom**; the page has no bottom menu and no footer. A known village shows as one line with a **Change** button. Labels show the unit ("Quantity (Litre)"). A quality part or helper text that is not needed yet is not shown. The older rule: a form has one main button at the bottom (48px, full width on a phone). Boxes where a person types or chooses use the `edge` border, so they are easy to see.

## List pages (My listings, My requirements)

- Listings | Requirements is a grey pill with the open page in white. Open | Closed are tabs with a line under the open one. The only solid green button is Post (with a plus icon).
- A card is one link (no Open button) with a chevron. It has the icon and name, the status badge at the top right, the amount with the full unit name, the place and one date.
- Chips are short (`All · 1`), the open chip is light green, and the row has no scroll bar.
- Links that belong to My account (My business) are not repeated on these pages.

## My business

- The summary keeps the bottom menu. When the form is open (Edit, or the first set up) the menu and the footer are hidden, the header has **← My account**, and Save and Cancel are in the fixed bar.
- The form has three cards (Business details, Location, Status). The status is a switch with a helper line and the word On or Off.
- A round Store icon is next to the title.

## My account

- The row **Alerts** (a bell in the soft circle, a help line, an **On/Off** switch like the one of My business) sits after My enquiries. When it is On, a link **Send me a test alert** shows the result in one line. When the browser blocked alerts the switch is off and cannot be used and the help line says how to allow them; when the browser cannot show alerts, there is no switch; when the server has no keys, the row is not shown.

- The top card is a profile header (round avatar with the first letter, name, mobile number) with an **Edit** button. The name box, Save and Cancel open only after Edit.
- The links are rows of one card (icon, name, one short help line, chevron). Admin rows are in the same card. Log out is a separate button below. The bottom menu stays.

## Marketplace (browse)

- The tabs are a grey pill (Goods for sale | Buyers want). The chips are All, the first three commodities and the chosen one; they wrap, there is no sideways scroll. The Filters button is on the right of the count line.
- A card is one link: icon, name, price, the amount as plain text, at most two quality chips, the place, one date line, and a foot with the seller (plain text) and "View details →".

## Home

- The greeting is the page title (`Namaste, Anurag`) with the business village in a small pill. Two buttons side by side: Sell stock (solid) and Post requirement (outlined).
- Right under the two buttons, **only when something needs me**: the **Enquiries banner**. It is **one slim row** (64px or more), soft amber (`accent-soft`, the normal corner and shadow), and one link. At the left a **bell** in a white circle with a **round number badge** (solid `accent`, dark `ink` text) on it, like a notification bubble. Then the **real sentence** about the newest item, with the right direction: _Sita Devi wants 20 Litre Milk_ (a buyer asks about my stock), _RajuRampal Dairy can supply 23 Quintal Potato_ (a seller answers my requirement), _Shree Dairy replied to your enquiry about Milk_ or _... to your offer of Milk_. Under it one small line in dark brown: **Waiting for your reply** or **New reply**, the time ("10 minutes ago") and "+2 more" when there is more. One item opens that enquiry; several open My enquiries. No list, no title, no foot link, no phone number, no animation. It is hidden for a visitor, when nothing needs me and when it cannot load.
- Under it, **only when alerts can be turned on here** (the browser can do push, the server has keys, this phone is off, the browser has not blocked us, and it was not hidden): the **Alerts banner**. It is **one slim row** (56px, white card with the thin border, no title and no list): a small green bell, one short line (_Get alerts for enquiries and replies_, two lines at most), a soft green **Turn on** button (44px) and a quiet **×** button (44px, named _Not now_) that hides the banner for 7 days. The browser's own Allow/Block question comes only after **Turn on**. A failure says so in the same row. It is calm (white, not amber), so the amber Enquiries banner stays the one that shouts.
- Then, only when there is something: the active row, four round category icons, and the latest deals (stock with a green badge, requirement with an amber badge). A part that cannot load is hidden. There is no technical status on Home.

## Filters sheet: Place

- One tap for the area: My village | My block | My district | All areas (the first three only when the place of my business is known). The sheet opens on All areas. The four boxes open with "Choose another place", or at once when the chosen place is not one of the pills.

## Enquiry page (one enquiry)

- Like the other detail pages: **← My enquiries** in the header (to the tab the person came from), the language pill, **no bottom menu and no footer**.
- **Summary card (about the post only):** round commodity icon and name, the status badge at the top right (soft amber Waiting, soft green Replied, grey Closed), **whose post it is** (_Your stock_, _Your requirement_, _Shree Dairy's stock_, _Anurag's requirement_), one price line **with its label** (_Listed price_ or _Expected price_), and the place with a pin. **No amount here**: the amount belongs to the first message.
- **Chat card, like WhatsApp:** a header (round icon, the business in bold, one muted line with the person and the phone, a soft green **Call** button), a thin line, and then the bubbles. **My** messages are on the **right** in soft green (`primary-100`), **their** messages on the **left** in grey (`page`), at most 85% wide, each with a small name on top (**You** or the name) and the time at the bottom right. The first bubble starts with a bold line that says what it is: _You asked about 20 Litre_, _You can supply 23 Quintal_, _Sita Devi wants 20 Litre_, _RajuRampal Dairy can supply 23 Quintal_ (without an amount: _... about this stock_, _... can supply this_). There is one message and one reply, so after the reply a muted line says **To talk more, please call.**
- **Your reply** (only the receiver of a Pending enquiry, once): quick-reply chips (44px, they wrap; they fill the box and never send), a 3-line box, a line with (i) _You can reply only once._ and the counter, and one full-width solid green **Send reply**.
- **Close this enquiry** is a quiet muted text button (44px) under the reply card, with an "are you sure?" popup. The line "An enquiry is not an order" is **not** on this page (it is on the form where the enquiry is sent).
