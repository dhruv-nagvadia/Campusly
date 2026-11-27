# B13. Notes overview (tab of the Diary overview)

Flow folder: `14-communication-diary-syllabus` | Brief: `0-requirements-14b-diary.md` (sections 4 PV7, PV9, 6, 11 screen b13, 20 A15, Q13, Q35) | Part: **14b-II Notes to parents** | Surface: responsive web.

Role: **Coordinator, Section Head** (classes in scope), **Vice Principal, Principal** (all), **Administrative Officer** (all, read only, no export). Trustees and every other role: none (403 `NOT_ALLOWED`, the server's words). The server sets `can` and `scopeLine`; the page never works out a role. API: `getNotesOverview` (`NotesOverviewDto`), `exportNotesRegister`.

Route: `/schools/:schoolId/diary?tab=notes` (`month=yyyy-mm`, `classId`, `category`, `status`, `page` in the address). The tab strip (Homework, Notes, Check before sending) is drawn by `DiaryOverviewPage`; this screen is the component `src/features/diary/parts/NotesOverviewTab.tsx` (`NotesOverviewTab`) mounted under it. Menu: the Daily item "Homework and notes".

## Purpose
Show leaders how notes to parents are going this month: how many were sent, how many parents have seen them, how many are not seen after the rule's days, how many wait for a check, and the latest notes, so they can act.

## Entry and exit
- Comes from: the Daily menu item and the **Notes** tab; the Home cards of b21 (14b-III).
- Goes to: the student's **Notes** tab for a row (`/schools/:schoolId/students/:studentId?tab=notes`); the Diary rules (**Diary rules**); the Check tab when `can.check`; a note page b10 through the row's link text.

## Fields and content
- Title **Diary** (shared with the other tabs), subtitle "Notes to parents, {month}. {scopeLine}" ("Your scope: Classes 6 to 8" for a Coordinator or Section Head).
- Actions at the top right: **Diary rules** (`can.openRules`), **Download notes register** (`can.export`; the file has **no note text**, the line under the button says so).
- **Filters** (collapsible "Filters" on a phone): **Month** (a month control, default this month, not in the future), **Class** (`classes`), **Category**, **Status** (All, Sent, Waiting for check, Returned, Withdrawn). **Clear filters**. Every change goes back to page 1.
- **Tiles** (four): **Notes this month** with "{n} appreciation · {n} behaviour" under it; **Acknowledged** (whole percent, "-" with "Nothing to measure yet" when null; "Phone calls are not counted."); **Not seen in {n} days** (the rule's days); **Waiting for approval** (with a link **Check before sending** when `can.check`).
- **Category buttons** (five, each with its count for the month and scope): a tap filters the table by that category; the chosen one is pressed. "All" clears it.
- **Latest notes**: from a wide container a table, below it one card per note. Columns: Date, Student (name and class), Teacher, Category, Note (first 120 characters in its script, "Voice note" for voice only, with "Last reply from the parent" when it has replies), Status (Sent with Seen / Not seen / Informed by phone / Could not deliver, Waiting for check, Returned, Withdrawn; text always). The student's name opens the student Notes tab; a second link **Open note** opens b10.
- **Paging**: Newer, Older, "Page 1 of 3 · 24 notes".

## Rules and validation
- Read only; only filters and the download are actions. A month after this month is not offered.
- Scope applies: a Coordinator or Section Head sees only classes in scope (the server filters; the class list holds only those).
- Acknowledged counts button and reply, not phone (Q13). Awaiting and Returned notes are listed to leaders in scope but never counted as Sent.
- The Administrative Officer sees the tab read only: no export button, the reason line "Only the Principal or the Coordinator can download the register." is printed in its place.
- Downloading writes `logEvent` on the server (PV10); the page shows toast "The register was downloaded." or the server's words.

## States to build
Loading (skeleton tiles and rows); error with **Try again** (a refresh error with data keeps the page and shows an alert); empty month (**No notes were written this month.** with **Clear filters** when filters are on); empty for filters (**No notes match these filters.**); refreshing (list dims, `aria-busy`); denied (**You cannot open this page.** and the server words); download busy and failed; read-only reason line; Light and Dark; 375 / 768 / 1440 / 1920.

## Locked fields
Export for a role that may not: replaced by the reason line, never hidden silently. Nothing else is locked.

## Responsive
375: tiles one column, category buttons wrap, rows as cards, filters in a collapsible panel. 768: tiles two columns, filters two columns. 1440 and 1920: four tiles in a row, the table at the container's width, content capped at the content maximum. No horizontal page scroll; the table scrolls inside its own card if needed.

## Accessibility
One `h1`; the tab strip is a labelled tab strip; tiles are a list named "This month"; category buttons are a labelled group with `aria-pressed`; the table has a caption; statuses are text, never colour alone; errors use `role="alert"`.

## Downstream
Nothing is written except the export log. Writing, sending, deciding, withdrawing and phone records refresh it (tag `Notes`).

## Role differences
Coordinator, Section Head: scope, export, Diary rules link read, Check tab when named. Vice Principal, Principal: all classes, export (Principal), Check tab. Administrative Officer: all, read only. Others: none.

## Exact copy
- Diary · Notes this month · Acknowledged · Not seen in {n} days · Waiting for approval · Phone calls are not counted.
- Download notes register · The file has no note text. · Only the Principal or the Coordinator can download the register.
- Latest notes · Open note · Last reply from the parent
- No notes were written this month. · No notes match these filters. · Newer · Older · Clear filters

## Built (2026-10-20)
Built by the 14b-II UI session: `src/features/diary/parts/NotesOverviewTab.tsx` (`NotesOverviewTab`) mounted by `pages/DiaryOverviewPage.tsx` for `?tab=notes`. The tab strip is `parts/DiaryTabStrip.tsx`: Homework is always shown; Notes and Check before sending are shown when the server answers the notes overview (Check when `can.check`). The "Not seen" tile names the rule's days from the Diary rules.
