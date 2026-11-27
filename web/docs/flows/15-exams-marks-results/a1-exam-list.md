# A1. Exam list (the dialogs a3 have their own doc)

Flow folder: `15-exams-marks-results` | Brief: `0-requirements-15a-exams-datesheets.md` (sections 3.4, 4 R1 to R7 and R13, 11 screens a1 and a3, 19 "Part 15a-1 contract", EX1 to EX20) | Part: **15a-1** | Surface: responsive web. Written before the page exists.

| Page | Route | Entry |
|---|---|---|
| **A1 Exam list** | `/schools/:schoolId/exams?year=&term=&group=&status=&q=&dialog=pack\|copy&group=` | Menu **Exams and date sheet** (`/school/exams`, Exams group of the Principal, Vice Principal, Section Head, Coordinator, Administrative Officer), the teacher's **Exams**, the Trustee's button **Exams** on the school profile page |
| **A3 Use board pack / Copy from last year** | dialogs of A1 (`?dialog=pack` and `?dialog=copy`) | buttons on A1 |

Code: `src/features/exams/pages/ExamListPage.tsx` (stub exists), parts in `src/features/exams/parts/`, paths in `examsUi.ts`. Calls: `GET /exams`, `POST /exams/export`, `GET /exams/pack/preview`, `POST /exams/pack/apply`, `GET /exams/copy-sources`, `POST /exams/copy` (all under `/schools/:schoolId`).

Who sees it: Principal, Vice Principal, Coordinator, Section Head (every exam; edit only inside their scope), named exam cell members, the Administrative Officer and Trustees (read and export), a teacher (only exams with a class the teacher teaches, and only those classes). Everyone else: "You cannot see this page." (`NOT_ALLOWED`).

## Purpose
One place to see every exam of a year, set exams up from a starter list in minutes, copy last year's setup, and see what still blocks marks entry (a scale or a formula that is not Ready).

## Content, top to bottom
1. **Header** "Exams", subtitle "The exams of {year}, with their terms, classes and status." Actions: **Add exam** (opens A2 empty), **Use board pack**, **Copy from last year**, **Export CSV** (when `can`).
2. **Tab strip** Exams, Grading scales, Term formula, Exam settings; the last three only when `can.viewSetup`.
3. **Year picker** (the Current year by default; Upcoming and Closed years are listed with their status tag). A Closed year shows the banner "{year} is closed. It is read-only." and every write button is disabled with that line.
4. **Not Ready banner** (`notReady`, exam cell only): one line per group, for example "Classes 9 to 10: the formula for Term 2 is a draft." with a link to Grading scales or Term formula. Hidden when empty.
5. **Tiles** Planned, Scheduled, Marks entry, Locked, Published (counts; each filters the table; active tile marked).
6. **Order of work strip** (`strip`): Set up exams, Send date sheet, Enter marks, Lock, Publish results, Report cards; "Set up exams" is current with "6 of 8 exams ready for marks"; the rest say "Comes in a later part" until they exist. Decorative: not buttons.
7. **Filters:** term, exam group, status, search by name. On a phone they sit in a collapsible group "Filters (2)".
8. **Table** (cards below 1024): name with the **Reopened** tag, type, term, classes (`classText`), dates ("12 Oct to 24 Oct 2026" or "No dates"), maximum, **Counts in term as**, marks entered ("Not open yet" until 15b), results ("Not published" until 15c), status chip (Planned, Scheduled, Marks entry, Locked, Published). The name opens A2. A row that cannot be edited shows its `readOnlyReason` as a muted line under the name ("This class is outside your section."). `setupReady` shows as a small warning under the status when marks entry cannot open ("Marks entry cannot open: the grading scale of Classes 9 to 10 is not Ready.").
9. **Use board pack** (dialog, screen a3, `a3-pack-and-copy.md`): opened by the button or `?dialog=pack&group=`.
10. **Copy from last year** (dialog, screen a3): opened by the button or `?dialog=copy`.
11. **Export CSV:** downloads the file of the answer (`fileName`, `csv`), toast "Exam list exported. 24 rows."

## Rules and validation
- A teacher sees only own classes: the empty state is "None of your classes has an exam yet."; a teacher cannot add, copy or open the pack.
- The Administrative Officer and Trustees read and export; Add, pack and copy are disabled with "Only the exam cell can change exams." (Trustee: "Trustees can read exams but not change them.").
- Both dialogs write nothing until the confirm button; pressing it twice sends the same `clientRequestId` and shows the same result.
- A skipped exam is never changed by a pack or a copy.
- A group outside the person's scope is not offered in the pack dialog; a copy by a scoped leader copies only what is in scope and lists the rest as skipped ("This class is outside your section.").

## States to build
Loading (tiles, table skeleton); error with **Try again**; empty year ("No exams in 2026-27 yet." with **Use board pack** and **Add exam**); filter with nothing ("No exam matches these filters." with **Show all exams**); teacher empty; read only (role, Trustee, Closed year, frozen school: banner with the server's `readOnlyReason`); not-Ready banner; dialogs: loading preview, no pack, nothing new to create ("Everything in this list already exists."), applying (button busy), success, partial (skipped list), error with retry and field-less banner; copy with no source ("No earlier year with exams to copy from."); export busy and done; Light and Dark; 375 / 768 / 1440 / 1920.

## Locked fields
Buttons the person may not use are shown disabled with the server's reason ("Only the exam cell can change exams."), not hidden, except the setup tabs and **Export CSV**, which are hidden for roles that never have them.

## Responsive
375: tiles two across, filters collapsed, cards instead of the table (name, status chip, classes, dates, counts), the strip scrolls inside itself, dialogs full screen. 768: tiles five across, cards two across. 1024 and up: the table (name, type, term, classes, dates, max, counts, status), dialogs 560 px. 1920: content capped. No horizontal page scroll.

## Accessibility
One `h1`; tiles are buttons with the count in the name; the table has a caption and column headers; status is text plus colour; the strip is a list with `aria-current="step"` on the current step; dialogs trap focus and close with Esc; results use `role="status"`, errors `role="alert"`.

## Downstream
Add, pack, copy and delete refresh the `Exams` tag (list, A2, A4 to A6). The exam rows are what 15b opens marks entry for and 15a-2 adds date sheets to.

## Role differences
Principal and Vice Principal: whole school; Coordinator, Section Head and named members: their groups; Administrative Officer, Trustee: read and export; teacher: own classes, read only; the setup tabs for the exam cell only.

## Exact copy
- Exams · The exams of {year}, with their terms, classes and status. · Add exam · Use board pack · Copy from last year · Export CSV
- Planned · Scheduled · Marks entry · Locked · Published · Reopened · No dates · Not open yet · Not published
- Starter list. Confirm with a school before launch. · No starter list for this group yet. Add the exams by hand. · Created {n} exams, skipped {m}. · Already exists. · This year has one term.
- All dates will be empty and scales and formulas come back as Draft. · No earlier year with exams to copy from. · Everything in this list already exists.
- No exams in {year} yet. · No exam matches these filters. · None of your classes has an exam yet.
- Only the exam cell can change exams. · Trustees can read exams but not change them. · This class is outside your section. · {year} is closed. It is read-only.
- Marks entry cannot open: the grading scale of {group} is not Ready.

## Built
Built (2026-10-23): `ExamListPage.tsx` with parts `ExamTabs` (tab strip and year picker), `ExamTiles` (tiles and order-of-work strip), `ExamRows` (table from 1024, cards below), `ExamQueryState` (403 and 404 states); styles `examList.module.css`. Filters are URL params (`year`, `term`, `group`, `status`, `q`, `dialog`); the filters collapse behind a button on a phone. A teacher is recognised by `can` (no add, no export, no setup tabs) for the empty text. The table shows marks entered and results in one column. Export CSV downloads the answer file with a BOM. UI tests: `src/features/exams/examSetup.ui.test.tsx` (group `15a-1-ui`). Not browser-checked at 375, 768, 1440, 1920 or in Dark (no browser in the build session).
