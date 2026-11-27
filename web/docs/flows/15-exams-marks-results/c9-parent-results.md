# C9. Parent Results

Flow folder: `15-exams-marks-results` | Brief: `0-requirements-15c-results-reportcards.md` (sections 4 P6 to P7, P10, P12 to P14, 22 RS6 to RS12, RS15, RS20, RS23) | Part: **15c-1** | Surface: responsive web (phone first).

| Screen | Route | Entry |
|---|---|---|
| **C9 Results list** | `/parent/exams/results?child=` | The Exams tab (a12) with its "New" result tag; the message link |
| **C9 One result** | `/parent/exams/results/:publicationId?child=` | A row of the list |

Code: `src/features/exams/sheet/pages/FamilyResultsPages.tsx` (`ParentResultsPage`, `ParentResultPage`, stubs today) using `src/features/exams/results/parts/ResultView.tsx` (`viewer="parent"`). Calls: `GET /parent/exams/results?childId=` (`useParentResultsQuery`), `GET /parent/exams/results/:pid?childId=` (`useParentResultQuery`), `POST /parent/exams/results/:pid/acknowledge`, `POST /parent/exams/results/:pid/recheck`.

Who sees it: a **parent** for own children (`NOT_YOUR_CHILD` 404, logged, otherwise). A **limited guardian** sees the limit sentence for that child.

## Purpose
Let a parent read the published result of a child, see how it has moved, acknowledge it, and ask for a re-check of a subject within the window.

## Content: the list
1. Child switcher (as the Exams tab), heading "Results", rows per published exam: exam name, date, headline (overall percent and grade, or grade only, per settings), a **New** tag until acknowledged, a **Corrected** tag when changed, "Withdrawn" rows with their message.
2. States `no_child`, `no_year`, `empty` ("No results yet."), `limited` (`RESULTS_TEXTS.limited`).

## Content: one result (`ResultView`)
1. Header: child, class and division, exam, published date; a **withdrawn** result shows only "This result has been withdrawn by the school and will be shared again."
2. Overall block: percent and grade, rank line only when on (with `RESULT_RANK_NOTE`).
3. Subject table: marks, max, percent, grade, remark, class average, highest (only the columns the school switched on and whose group is big enough); "Absent", "Medical leave", "Exempt" for those papers; "Corrected on {date}" on a corrected row.
4. **Trend**: per subject the percent (or grade) of earlier exams with an up, down or same arrow.
5. **Acknowledge** block: button **Acknowledge** ("I have seen this result"), or "Acknowledged by {first name} on {date}"; the guardian who acknowledged sees the full name.
6. **Re-check** per subject: a button **Ask for a re-check** with a reason box (3 to 300 characters) while the window is open ("until 18 Dec"), the sentence "A re-check is a check of adding up and entry, not a re-evaluation.", the open request ("Re-check asked on 16 Dec, RC-0012") and the teacher's reply when answered; after the window "The re-check window closed on 18 Dec."; with a window of 0 days the off sentence.

## Rules and validation
- Opening writes a view for the guardian and the version, never from a preview (RS11); the list never writes a view.
- One acknowledgement per student and version; the second guardian gets `alreadyBy` and no button; no undo (RS12).
- Re-check: reason required (`REASON_REQUIRED`), one Open per student, exam and subject (`RECHECK_OPEN`), `WINDOW_CLOSED`, `RECHECK_OFF`, `NOT_IN_RESULT`; a new request after an answer is allowed while the window is open.
- A limited guardian gets state `limited` on the list and 404 on a result opened by id (RS20); a closed year is read only (RS23).
- Hidden values are `null` and are not drawn; never show a blank column.

## States to build
Loading, error with **Try again**, 404 ("This result was not found."), withdrawn, limited, no results, a child with ML, AB or EX rows, window open, closed, off; acknowledging spinner, re-check sending, success toasts ("Thank you. The school knows you have seen this result.", "Re-check asked. The teacher will reply within 3 working days."); Light and Dark; 375, 768, 1440, 1920.

## Locked fields
The re-check form is disabled with the window sentence when closed or off; Acknowledge is hidden once acknowledged by anyone.

## Responsive
375: subjects as cards with the figures in two columns and the trend as a small row; 768 and up: table with the trend beside the subject; the Acknowledge bar sticks to the bottom on phones.

## Accessibility
Table with caption "Subject results", arrows have text ("up from 62 percent"), buttons have visible labels, status messages via `role="status"`, the re-check dialog is labelled per subject.

## Downstream
Writes the view (tracker "Seen", c6), the acknowledgement (tracker, c12), the re-check (c7) and clears the "New" tag on the Exams tab (`ExamFamilyDto.resultsNew`, `ResultsFamilyListDto.newCount`).

## Role differences
Parent only. The Student has c10 (read only).

## Exact copy
- Results · New · Corrected · Acknowledge · Acknowledged by {first name} on {date} · Ask for a re-check
- You can ask for a re-check until {date}. · The re-check window closed on {date}.
- A re-check is a check of adding up and entry, not a re-evaluation. · No results yet.

## Built
Built (2026-10-24): `src/features/exams/sheet/pages/FamilyResultsPages.tsx` (`ParentResultsPage`, `ParentResultPage`) with `results/parts/FamilyResultsList.tsx` (child tabs with the New count, every `ResultsFamilyState` sentence, rows that link to the result) and `results/parts/ResultView.tsx` (the one result component: header, overall tiles, subject table from 640 and subject cards below it, progress lines with arrows that have text, Acknowledge block, re-check dialog per subject, requests and replies, withdrawn message); styles `results/resultView.module.css`. The Exams tab card "Results and report card" links to the list with the New count. Not browser-checked at 375, 768, 1440, 1920 or in Dark (no browser in the build session). UI tests: `results/resultsFamily.ui.test.tsx` (group `15c-1-ui`).
