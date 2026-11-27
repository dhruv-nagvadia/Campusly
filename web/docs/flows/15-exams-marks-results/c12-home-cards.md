# C12. Results Home cards

Flow folder: `15-exams-marks-results` | Brief: `0-requirements-15c-results-reportcards.md` (sections 4, 22 RS11, RS15, RS30, RSD9) | Part: **15c-1** | Surface: responsive web.

| Screen | Route | Entry |
|---|---|---|
| **C12 Home cards** | Home (`/home` in each role) | Mounted in `HomePage` |

Code: `src/features/exams/results/parts/ResultsHomeCards.tsx` (to build). Calls: `GET /schools/:id/results/home` (`useResultsHomeQuery`, a block is null without the card); the parent card reads `newCount` from `GET /parent/exams/results`.

Who sees it: by role, below.

## Purpose
Put the next result action on each person's Home: what to publish, what is waiting, who has not acknowledged, which re-checks are open, and for a parent, a new result.

## Content
| Role | Card | Shows | Link |
|---|---|---|---|
| Principal | **Results waiting** | requests awaiting the Principal and scheduled classes ("2 awaiting, 1 scheduled for 16:00") | c1, Approvals type `results` |
| Exam cell | **Results to publish** | locked classes not yet sent or published ("3 classes ready") | c1 |
| Class teacher | **Not yet acknowledged** | students with a published result not acknowledged or informed ("6 students") | c6 |
| Subject teacher | **Re-checks open** | open requests assigned to the teacher, overdue in red | c7 |
| Exam cell, Principal | **Re-checks open** | school total and overdue | c7 |
| Parent | **New result** | "{child}'s Half-yearly result is ready" per child | c9 |

## Rules and validation
- The home call releases due schedules and sends the day's overdue alert once (RS30); it never writes a view.
- A role without a card gets `null` for that block and nothing is drawn; an empty count draws no card.
- Counts follow the same scope rules as the screens they open.

## States to build
Loading skeleton, error (card hidden with a small retry), zero (hidden), several children (one line each), overdue emphasis; Light and Dark; 375, 768, 1440, 1920.

## Locked fields
None; cards are links.

## Responsive
375: full-width cards in the Home stack; 768 and up: the Home grid.

## Accessibility
Each card is one link with a descriptive label ("Results waiting, 2 awaiting approval"); counts are text, not colour alone.

## Downstream
Opens c1, c6, c7, c9 and Approvals; cache tags `Results`, `ResultsParent`, `Rechecks` keep the counts fresh after every action.

## Role differences
As the table; Trustee, Administrative Officer and Student have no result card (the Student's Exams tab shows the result itself).

## Exact copy
- Results waiting · Results to publish · Not yet acknowledged · Re-checks open · New result
- {n} classes ready · {n} students · {n} overdue

## Built
Built (2026-10-25): `parts/ResultsHomeCards.tsx` mounted in `HomePage` after ExamHomeCards. Principal 'Results waiting', exam cell 'Results to publish', class teacher 'Not yet acknowledged' (one line and tracker link per division), subject teacher 'Re-checks open', parent 'New result' from `useGetParentResultsQuery`. Each card is hidden at zero and on 403 or 404, with skeleton and retry. Not browser-checked. UI test: `results/results.ui.test.tsx` (class teacher and subject teacher cards not covered).
