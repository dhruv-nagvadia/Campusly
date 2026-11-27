# B20. Behaviour log (tab of the Diary)

Flow folder: `14-communication-diary-syllabus` | Brief: `0-requirements-14b-diary.md` (sections 3.8, 4 BL1 to BL5, 6, 8, 11 screen b20, 22, Q10) | Part: **14b-III Behaviour log and Home** | Surface: responsive web.

Role: the **class teacher and co-class teacher** (own division), the **Coordinator and Section Head** (classes in scope), the **Vice Principal** and the **Principal** (all). **Never** the Administrative Officer, a Trustee, a subject teacher without a division, any other staff role, a parent or a student (403 `NOT_ALLOWED`, in the server's words). The Principal can switch the whole log off in the Diary rules (Q10): the server then answers 403 `LOG_OFF` and the page explains. API: `getBehaviourLog` (`BehaviourLogDto`), `exportBehaviourLog`. The server sets `can`, `scopeLine` and the filter lists; the page never works out a role.

Route: `/schools/:schoolId/diary?tab=behaviour` (`yearId`, `classId`, `divisionId`, `termId` or `month=yyyy-mm` in the address) and the same page at `/schools/:schoolId/diary/behaviour` (a class teacher has no Diary overview, so the Class notes page links to this one). The tab strip (Homework, Notes, Check before sending, **Behaviour log**) is drawn by `DiaryOverviewPage` for the roles that read the overview; this screen is the component `src/features/diary/parts/BehaviourLogTab.tsx`.

## Purpose
Show, in one place, which children are being praised and which have Behaviour notes this year, so a class teacher, a coordinator or the Principal can notice a child who needs help early or a child who deserves a word, and can look at one class, one division, one term or one month. Points come only from notes the parents have been sent. The log is for staff only: "Points are for staff only." is on the page, and a parent or a student never sees a point.

## Entry and exit
- Comes from: the **Behaviour log** tab of the Diary (leaders); the **Behaviour log** button on Notes for my class (class teacher, when the log is on); a link on the student's Notes tab where points are shown.
- Goes to: the student's **Notes** tab for a child (`/schools/:schoolId/students/:studentId?tab=notes`); the Diary rules (**Diary rules**, for the Principal and the Administrative Officer; on the switched-off state).

## Fields and content
- Title **Behaviour log**, subtitle "{period}. {scopeLine}" ("Whole year 2026-27", "Term 1", "October 2026"; "Your scope: Middle and Secondary 6-10", "Your division: 11-A"), and the line **Points are for staff only.**
- Action at the top right: **Download behaviour log** (`can.export`: the Principal and the Coordinator or Section Head in scope). The file has one row per child with Student, Class, Appreciation notes, Behaviour notes, Points, Period and **no note text, no parent name and no phone number**; the line under the button says so. For everyone else the reason line "Only the Principal and the coordinators can download the log." is printed in its place.
- **Filters** (collapsible "Filters" on a phone): **Year** (only when the school has a closed year too), **Class** (classes of the scope), **Division** (divisions of the scope, narrowed by the class), **Period**: Whole year, a term, or a month (a month and a term are never chosen together; the control is one Period select with "Whole year", the terms and the months of the year). **Clear filters**.
- **Tiles** (four): **Appreciation notes**, **Behaviour notes**, **Points** (appreciation minus behaviour, a minus sign for a negative number), **Children** with "{n} praised · {n} with a concern".
- **Most appreciated**: up to **10** children with the most Appreciation notes in the period (then the better points, then name): rank, child (name, class), the number of Appreciation notes, points. Each row opens the child's Notes tab. Empty: "No Appreciation notes in this period."
- **Behaviour concerns**: up to **10** children with Behaviour notes, most notes first. A child with **2 or more** Behaviour notes in the period carries the tag **Repeated** (text, not only colour). Each row opens the child's Notes tab. Empty: "No Behaviour notes in this period."
- **By division**: one row per division with notes: division, Appreciation, Behaviour, Points, Children (with a counted note). Empty: "No division has Appreciation or Behaviour notes in this period."
- **By month**: one row per month of the year up to today for the scope and the class or division filter (the period filter does not apply): month, Appreciation, Behaviour, Points. A tap on a month sets the Period filter to it.
- From a wide container the lists and tables are tables; below it each row is a card.

## Rules and validation
- **Points (BL1)**: a **Sent** Appreciation note +1, a **Sent** Behaviour note -1, every other category 0. A note that is Awaiting, Returned or Withdrawn gives nothing; a withdrawn note takes its point away. Two notes on one day both count. Points are worked out when the page is read and are never stored.
- **Scope (BL3)**: a class teacher reads the children now in the own division (a child who moved counts where the child is now, Q40); a leader the classes in scope; the Vice Principal and the Principal all. A division outside the scope is 403, a division that does not exist 404.
- **Period**: a term or a month, not both ("Choose a term or a month, not both."); a month must be yyyy-mm; a term must belong to the chosen year. The filters are in the address so a page can be shared inside the school.
- **Year (BL5)**: per academic year; a Closed year shows the same figures, read only (nothing on this page can be changed anyway).
- **Switch (Q10)**: when "Behaviour log" is off in the Diary rules, the page shows **The behaviour log is switched off.** with "The Principal can turn it on in the Diary rules." and, for the Principal and the Administrative Officer, a **Diary rules** button; the Notes tab of a student shows no points; the tab and the button disappear. Switching it on again brings everything back (notes are never deleted by the switch).
- Downloading writes `logEvent` on the server (PV10) and shows the toast "The behaviour log was downloaded." or the server's words.

## States to build
Loading (skeleton tiles and rows); error with **Try again** (a refresh error with data keeps the page and shows an alert); empty year ("Nobody has Appreciation or Behaviour notes yet."); empty for filters ("No notes match these filters." with **Clear filters**); refreshing (the page dims, `aria-busy`); denied ("You cannot open this page." and the server's words); switched off; download busy and failed; read-only reason line; Light and Dark; 375 / 768 / 1440 / 1920.

## Locked fields
Download for a role that may not: replaced by the reason line, never hidden silently. Nothing else is locked.

## Responsive
375: tiles one column, filters in a collapsible panel, every list as cards, no horizontal scroll. 768: tiles two columns, filters two columns, lists as cards. 1440 and 1920: four tiles in a row, the two lists side by side as tables, the by-division and by-month tables below, content capped at the content maximum. Tables scroll inside their own card if needed.

## Accessibility
One `h1`; the tab strip is a labelled tab strip; tiles are a list named "Totals for the period"; each list has a heading and a caption; "Repeated" and the sign of a point are text; the tap on a month is a button with the month in its name; errors use `role="alert"`.

## Downstream
Nothing is written except the export log. A note that is sent, approved, returned, withdrawn or edited refreshes it (tag `Notes`); saving the Diary rules refreshes it (tag `Diary`). `behaviourOf` (domain `src/domain/behaviour.ts`; server `behaviourOfStudent`; route `GET /diary/students/:studentId/behaviour`) gives the report card remarks screen of Flow 15 the same points by term; it honours the switch and the role limits.

## Role differences
Class teacher and co-class teacher: own division, no download. Coordinator, Section Head: scope, download. Vice Principal: all, no download. Principal: all, download, Diary rules link. Administrative Officer, Trustee, every other role: none.

## Exact copy
- Behaviour log · Points are for staff only. · Download behaviour log · The file has no note text.
- Only the Principal and the coordinators can download the log.
- Appreciation notes · Behaviour notes · Points · Children · {n} praised · {n} with a concern
- Most appreciated · Behaviour concerns · Repeated · By division · By month
- No Appreciation notes in this period. · No Behaviour notes in this period. · Nobody has Appreciation or Behaviour notes yet.
- The behaviour log is switched off. · The Principal can turn it on in the Diary rules.
- Choose a term or a month, not both.

## Built notes (2026-10-20)
- Files: `src/features/diary/parts/BehaviourLogTab.tsx` (the screen), `behaviour.module.css`, `src/features/diary/pages/BehaviourLogPage.tsx` (standalone, no tab strip), route `/schools/:schoolId/diary/behaviour`; `DiaryTabStrip` shows the **Behaviour log** tab when `getNotesOverview` says `can.behaviour` (allowed and switched on); `ClassNotesPage` shows a **Behaviour log** button when the log answers for the person. The Diary rules page has the **Behaviour log** switch enabled (editable by the Principal and the Administrative Officer, saved with the other rules; the "In short" block says whether it is on).
- The **Children** tile counts children with at least one counted note once (`tiles.children`); a child with both kinds is in "praised" and in "with a concern". The Class and Division filters are shown only when the scope has more than one; the Year filter only when the school has a closed year as well as the current one.
- The Behaviour log is hidden, not read only, for an Administrative Officer and a Trustee (the server answers 403 `NOT_ALLOWED`; the page prints "You cannot open this page.").
- Tests: `src/domain/behaviour.test.ts` (rules), `src/mock/diaryBehaviour.test.ts` (server), `src/features/diary/behaviour.ui.test.tsx` (screen, switch and Home cards); group `14b-III` of `scripts/test-flow.mjs`.
