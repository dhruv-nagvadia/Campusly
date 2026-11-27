# A9. Parent: Messages, Circulars (the list)

Flow folder: `14-communication-diary-syllabus` | Brief: `0-requirements-14a-circulars.md` (sections 1, 4 R15, R18, R43, 7, 11 screen a9, 12) | Part: **14a-1 Circulars and staff notices** | Surface: responsive web, phone first.

Role: **Parent** (the Parent workspace; guardian found by mobile number). One list for the whole family: a circular is for a school, a class or a division, so it is not split by child. The line **For Aarav, Diya** names the children it concerns.

Route: `/parent/circulars`. Menu: Parent **Messages**. API: `getParentCirculars` (`ParentCircularListDto`).

## Purpose
Let a parent see every circular the school has sent to their family, newest first, and see at once which ones they have not opened yet.

## Entry and exit
- Comes from: the menu item **Messages**, the Home card **Unread circulars (n)**, a WhatsApp, SMS or email link (that opens the public page A11, which tells the parent to open the app).
- Goes to: A10 (one circular) for every row.

## Fields and content
- Title **Messages**, subtitle "Circulars from the school."
- **Strip of tabs**: **Circulars** (with the unread count when above 0: "Circulars (2)"), **Chat** and **Calendar**. Chat (A18) and Calendar (A17) are links to their pages; the current tab is plain text.
- **Rows**, newest first, one card per circular and the whole card is the link to A10:
  - Title, circular number (`CIR/26/0004`), the sender ("Principal"), date and time.
  - Tags (text always): **New** (unread), **Emergency**, **Withdrawn** (any other `tag` the server sends is drawn as it is), **Poll** or **Consent form** for those kinds.
  - Preview: the first 140 characters of the text, plain text.
  - **For Aarav, Diya** when the circular is for some children; nothing for a whole-school circular.
- **Unread**: a dot before the title, a highlighted (accent) border, a bold title and the word **New**. Colour is never the only sign.
- A circular the parent has read looks plain: no dot, normal border, no "New".

## Rules and validation
- Read only; nothing is saved here. Opening the list does not count as reading (R18): only opening the circular (A10) does.
- A parent sees only the circulars for own children's school, class and division (R43). A staff notice never shows here.
- A Withdrawn circular stays in the list with its tag; its text is still readable.
- The page never renders HTML: the preview is text.

## States to build
Loading skeleton; error with **Try again**; empty (**No circulars yet.**); list; refreshing (list dims, `aria-busy`); unread and read rows; Emergency and Withdrawn tags; Light and Dark; 375 / 768 / 1440 / 1920.

## Locked fields
There is nothing to edit.

## Responsive
375: one column, each card full width, tabs on one row (the strip scrolls inside itself if the words do not fit), card tap area at least 44 px. 768: same, cards wider. 1440 and 1920: content capped at the content maximum, one column. No horizontal page scroll.

## Accessibility
One `h1`; the list is a `ul` named "Circulars"; each row is one link whose name starts with the title (and "New" when unread); tags are text; the disabled tabs are real disabled buttons; errors use `role="alert"`; focus ring visible.

## Downstream
Nothing is written here. Opening a row calls A10, which records the read for the family.

## Role differences
Parent only. Student sees A12 (their own, read only); staff see their notices (a8). Anyone else who types the address sees "Page not found".

## Exact copy
- Messages · Circulars from the school. · Circulars · Circulars (2) · Chat · Calendar
- New · Emergency · Withdrawn · Poll · Consent form · For Aarav, Diya
- No circulars yet. · When the school sends a circular, it shows here.
