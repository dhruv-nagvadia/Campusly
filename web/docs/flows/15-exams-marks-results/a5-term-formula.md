# A5. Term formula and calculator

Flow folder: `15-exams-marks-results` | Brief: `0-requirements-15a-exams-datesheets.md` (sections 3.6, 4 R14 to R16, 11 screen a5, 19 "Part 15a-1 contract", EX28 to EX34, EXD9, EXD10, EXD12) | Part: **15a-1** | Surface: responsive web. Written before the page exists.

| Page | Route | Entry |
|---|---|---|
| **A5 Term formula** | `/schools/:schoolId/exams/formula?year=&group=<groupId>&term=<termId or year>` | The tab **Term formula**; links in the not-Ready banner of A1, from A2 ("Counts in term as") and from A4 |

Code: `src/features/exams/pages/TermFormulaPage.tsx` (stub exists), parts in `src/features/exams/parts/`. Calls: `GET /exams/formula/overview`, `GET /exams/formula`, `PUT /exams/formula`, `POST /exams/formula/calc`, `DELETE /exams/formula/:fid`, `POST /exams/formula/:fid/ready`.

Who sees it: the exam cell inside the group's scope edits a Draft and uses the calculator; the **Principal** marks a formula Ready; the Vice Principal edits (whole school); Coordinator, Section Head and named members read outside their scope. Everyone else: "You cannot see this page."

## Purpose
Say, once for each exam group and term, how the exams of the term make the term total (for example Periodic test 10, Internal assessment 10, Half-yearly 80) and how the terms make the year; try it with a sample student before it counts.

## Content, top to bottom
1. **Header** "Term formula", subtitle "How the exams of a term make the term total." Tab strip and year picker as on A1.
2. **Group chips** (from `overview.groups`): one per exam group with its classes ("Classes 9 to 10"); a group out of scope is greyed with "This class is outside your section."; a group marked No formal exams is disabled with "{group} has no formal exams."
3. **Term tabs** for the chosen group: Term 1, Term 2, **Year** (when the year has two terms or more), each with a status dot and word: **No formula**, **Draft**, **Ready**; the tooltip shows the first problem.
4. **Formula card** (`FormulaDto`):
   - **Term total** (whole 1 to 1000, default 100) and **Show totals as** (Whole marks, One decimal).
   - **Lines** table: **Counts** (the source in words: "Periodic tests of Term 1", "Half-yearly", "Notebook of Internal Assessment 1", "Term 1"), **Out of** (`maxText`, "out of 40"), **Contributes** (number, steps of 0.1), **Best of** (number or empty; only for a set of exams; the helper "of 3 tests", empty means every test is averaged), the line's problem under it ("No periodic tests in Term 1 for this group yet."), **Remove**. **Add line** menu (`choices`; entries already used are disabled with "Already in the formula"; a Year formula offers only the terms).
   - **Weight total:** "Weights add up to 90, not 100." in danger colour with the difference "10 short" or "5 over"; "Weights add up to 100." in success colour when equal.
   - **Counts in term as** (read only): one line per exam of the group and term, "Half-yearly: 80 of 100", "Periodic Test 1: best 2 of 3 PTs, 10 of 100", "Not in the term formula".
   - **The scale:** "Grades come from CBSE 8-point (Ready)" as a link to A4, or "No grading scale for this group yet." with a link.
   - Buttons: **Save draft**, **Mark Ready** (Principal; disabled with the first problem, or "The Principal marks this Ready." for others), **Delete formula** (a Draft not in use), and the status line "Ready, marked by Kiran Desai on 12 Oct 2026" or "Draft".
5. **Calculator** card (a sample student; works on the unsaved formula): a row per test behind each line (`lines[].tests`): label, a **Marks** box (0 to the maximum) or a **Code** select (none, Absent, Medical leave, Exempt; choosing a code empties the marks). **Calculate** (or live after a pause of 400 ms). Answer: per line "Best 2 of 3: used PT 2 36/40 and PT 3 30/40, average 82.5 percent, 8.25 of 10" and a left-out note ("PT 1 left out: medical leave"), then **Term total 77 of 100**, **Percent 77**, **Grade B1** (with the point when the scale has points), and "Below the pass mark of 33" when it applies. "Absent counts zero. Medical leave and Exempt are left out of the total." is the fixed helper. Same function as the results use.

## Rules and validation
- Lines at most 8; the same source once; contribution a multiple of 0.1 from 0.1 to the total ("Enter 0.1 to 100."); best of 1 to M - 1 for a set ("Best of must be 1 to 2. Leave it empty to count every test."); a Year formula uses terms only. The page checks for speed; the server decides and sends `fields` (`lines.1.bestOf`).
- A save is always possible (a Draft): problems such as short weights come back and stay on the page; **Mark Ready** is refused until none is left (`WEIGHTS_NOT_100`, `FORMULA_INCOMPLETE`).
- Editing a Ready formula that is not in use sets it back to Draft; the page says so before Save. A formula **in use** (marks entry started for an exam of it) asks for a reason (10 to 200), stays Ready and is logged.
- Calculator values: marks 0 to the maximum ("Enter 0 to 40."), a code and marks are not both allowed.
- Only the exam cell inside scope edits; the Principal marks Ready; others see every box disabled with the reason at the top and under the buttons.
- Leaving with unsaved changes asks "Leave without saving?".

## States to build
Loading (chips, tabs, card, calculator skeletons); error with **Try again**; no group chosen (first group in scope preselected); **No formula** tab ("No formula for Term 2 of Classes 9 to 10 yet." with **Start a formula**, which opens the card with the term total and no lines, and a link "Use the board pack" when a pack exists); Draft with problems; Ready; in use (reason box); saving; saved (toast "Formula saved."); Ready (toast "Formula marked Ready."); delete confirmation; Year tab for a one-term year ("This year has one term, so there is no Year formula."); calculator: empty sample, answer, left-out lines, all lines left out ("All lines left out. There is no percent."), no scale ("No grading scale for this group yet, so no grade is shown."), error with retry; read only (role, Trustee, outside scope, closed year, frozen school); Light and Dark; 375 / 768 / 1440 / 1920.

## Locked fields
Disabled, never hidden, each with its reason: every field outside the person's scope or role, Ready for non-Principals, **Remove** of the last line of a Ready formula that is in use is allowed only with a reason (reason box shown).

## Responsive
375: group chips scroll sideways inside their own strip, tabs become a select, the lines become stacked cards (source, out of, contributes, best of), the calculator below the card, sticky Save bar. 768: lines as two-column cards, calculator below. 1024 and up: lines as a table; the calculator beside the card from 1440. 1920: content capped. No horizontal page scroll.

## Accessibility
One `h1`; the weight total is a polite live region; the calculator answer is `role="status"`; every number box has a label that names the line ("Contributes, Half-yearly"); status dots carry text; the menu of sources is a real menu with keyboard support.

## Downstream
Marks entry (15b) opens only for an exam whose group has a Ready scale and a Ready formula for the exam's term; results and report cards (15c) call the same `computeTerm`; A1 and A2 show "Counts in term as" from the lines; the Year formula is read by the year report card (15c).

## Role differences
Principal: edits and marks Ready; Vice Principal: edits (whole school); Coordinator, Section Head, named member: edit inside scope, read outside; Administrative Officer, teacher, Trustee: no page.

## Exact copy
- Term formula · How the exams of a term make the term total. · Add line · Save draft · Mark Ready · Delete formula · Start a formula · Calculate
- Weights add up to {sum}, not {total}. · Weights add up to {total}. · {n} short · {n} over
- No periodic tests in {term} for this group yet. · Best of must be 1 to {M-1}. Leave it empty to count every test. · Enter 0.1 to {total}. · Already in the formula
- Absent counts zero. Medical leave and Exempt are left out of the total. · All lines left out. There is no percent. · No grading scale for this group yet, so no grade is shown.
- Counts in term as · Not in the term formula · Term total {n} of {max} · Below the pass mark of {n}
- This formula goes back to Draft. The Principal marks it Ready again. · Marks entry has started for {exam}. A change needs a reason and is logged. The formula stays Ready.
- The Principal marks this Ready. · This year has one term, so there is no Year formula.
- Formula saved. · Formula marked Ready. · Leave without saving?

## Built
Built (2026-10-23): `TermFormulaPage.tsx` with parts `FormulaEditor`, `FormulaLines` (with the Add line menu, Esc closes it), `FormulaCalculator` (live after 400 ms, plus Calculate), `formulaDraft.ts`; styles `formula.module.css`. The DTO has no "in use" flag, so the reason box appears after the server answers `REASON_REQUIRED`; until then the page says the formula goes back to Draft. Term tabs are a select below 640. The calculator sits beside the card from 1536 and below it otherwise. Not browser-checked at the four widths or in Dark.
