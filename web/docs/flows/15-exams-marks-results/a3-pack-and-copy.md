# A3. Use board pack and Copy from last year (two dialogs on the exam list)

Flow folder: `15-exams-marks-results` | Brief: `0-requirements-15a-exams-datesheets.md` (sections 3.11, 4 R4 and R5, 11 screen a3, 19 "Part 15a-1 contract", EX16 to EX20, EXD15, EXD16) | Part: **15a-1** | Surface: responsive web. Written before the page exists.

| Dialog | Route | Entry |
|---|---|---|
| **A3a Use board pack** | `?dialog=pack&group=<groupId>` on A1 | **Use board pack** on A1; the empty-year state |
| **A3b Copy from last year** | `?dialog=copy` on A1 | **Copy from last year** on A1 |

Code: parts of `src/features/exams/pages/ExamListPage.tsx` (`parts/ExamPackDialog.tsx`, `parts/ExamCopyDialog.tsx`). Calls: `GET /exams/pack/preview?groupId=`, `POST /exams/pack/apply`, `GET /exams/copy-sources?yearId=`, `POST /exams/copy`.

Who sees it: the exam cell inside scope (pack: for the groups in scope; copy: what is in scope). Others do not see the buttons that open it (disabled with the role reason on A1).

## Purpose
Set up the exams of a year in minutes, from a starter list for the school's board, or from the setup of an earlier year, without ever overwriting what already exists.

## A3a Use board pack
1. **Title** "Use the board pack". **Group select:** the groups in scope that have exams (a group marked No formal exams is not offered). One group is preselected when `?group=` is given or only one is offered.
2. **Note** at the top, always: "Starter list. Confirm with a school before launch."
3. **Preview** (`ExamPackPreviewDto`), loaded when the group changes: a table of the exams that will be created (name, type, term, classes, maximum, parts such as "Notebook 5, Subject enrichment 5"), a muted list of the ones that will be skipped with the reason ("Already exists.", "This year has one term."), the formulas that will be added as Draft ("Term 1: Periodic tests best 2 of 3: 10, Internal assessment: 10, Half-yearly: 80 (total 100)") and the scales ("CBSE 8-point: will be added", "Co-scholastic A to C: already in this year, will be attached"). Counts line "Create 11 exams, skip 1."
4. **Buttons:** **Create exams** (disabled while loading, with nothing to create, or without a pack) and **Cancel**.
5. **No pack:** "No starter list for this group yet. Add the exams by hand." with **Add exam** (opens A2) and the create button disabled.
6. **Result** (replaces the preview): "Created 6 exams, skipped 1.", "1 formula and 2 scales added as Draft.", the skipped list, links **Open the exam list**, **Grading scales**, **Term formula**. Pressing Create twice shows the same result (same `clientRequestId`).
7. **Errors:** `NO_PACK` (shown as 5), `ALREADY_EXISTS` ("Everything in this list already exists." with the skipped list), `OUT_OF_SCOPE`, `YEAR_CLOSED`, school locks: a danger alert in the dialog with **Try again** where it makes sense.

## A3b Copy from last year
1. **Title** "Copy from last year". **Source year select** (`sources`), the target is the year shown on A1 (named in the text: "Copy into 2027-28").
2. **Summary** of the chosen source: "24 exams, 4 groups, 5 scales, 6 formulas."
3. **Mapping table:** classes (`Class 7` to `Class 7`, or "Not in 2027-28, skipped"), terms (`Term 1` to `Term 1`), and the line "Subjects are matched by the class's subjects. A paper whose subject is not taught in the class is skipped."
4. **Promise line:** "All dates will be empty. Scales and formulas come back as Draft and the Principal marks them Ready."
5. **Buttons:** **Copy exams** (disabled when `canCopy` is false, with `reason`: "This year already has every one of these exams.") and **Cancel**.
6. **Empty:** "No earlier year with exams to copy from." (`emptyText`), no select.
7. **Result:** "Created 12 exams, 2 scales and 4 formulas. Skipped 1: Half-yearly already exists for Class 7." and the skipped list, links as above.
8. **Errors:** `SAME_YEAR` (the select never offers the target), `NOTHING_TO_COPY` ("Nothing new to copy."), `YEAR_CLOSED`, school locks.

## Rules and validation
- Opening a dialog and changing a select never write anything; only the create and copy buttons do, once.
- A skipped exam is never changed. A pack or copy never deletes anything.
- The pack is the group's board pack (CBSE or GSEB); a school on another board sees "No starter list for this group yet."
- Dates are never copied; marks, results, tickets and date sheets do not exist in this part.
- Inside scope only: a group outside the person's scope is not offered; a copy by a scoped leader lists out-of-scope classes as skipped.

## States to build
Preview loading skeleton; preview error with **Try again**; no pack; nothing to create; creating (button busy, select disabled); success; partial success with skipped list; copy: no source year, source with nothing new, copying, success, partial; closed year; read only; Light and Dark; 375 / 768 / 1440 / 1920.

## Responsive
375: a full-screen dialog, tables become stacked lists (one line per exam with chips), buttons stacked, sticky footer. 768 and up: a centred dialog 560 to 720 px wide with the tables inside, scrolling inside the dialog only. No horizontal page scroll.

## Accessibility
Dialog with a title and described-by note; focus goes to the group select, then to the result heading after a save; the result is `role="status"`, errors `role="alert"`; the preview table has a caption; Esc closes unless a request is running.

## Downstream
A pack or copy refreshes the `Exams` tag: the exam list, the groups' readiness, the scales and the formulas. New formulas and scales are Draft: they show in the not-Ready banner of A1 until the Principal marks them Ready.

## Role differences
Principal and Vice Principal: every group; Coordinator, Section Head and named members: their groups; nobody else sees the buttons.

## Exact copy
- Use the board pack · Copy from last year · Create exams · Copy exams · Cancel · Open the exam list
- Starter list. Confirm with a school before launch. · No starter list for this group yet. Add the exams by hand.
- Create {n} exams, skip {m}. · Created {n} exams, skipped {m}. · Already exists. · This year has one term. · Everything in this list already exists.
- All dates will be empty. Scales and formulas come back as Draft and the Principal marks them Ready.
- No earlier year with exams to copy from. · This year already has every one of these exams. · Subject not taught in {class} this year.
- Created {n} exams, {s} scales and {f} formulas. Skipped {m}: {first reason}.

## Built
Built (2026-10-23): `parts/ExamPackDialog.tsx` and `parts/ExamCopyDialog.tsx`, opened by `?dialog=pack|copy` on a1. The previews are stacked lists (not tables) at every width. Both keep one `clientRequestId` per dialog and per chosen group or source year, move focus to the result, and show the skipped list. Opening or changing a select writes nothing.
