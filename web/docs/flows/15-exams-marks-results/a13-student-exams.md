# A13. Student Exams tab

Flow folder: `15-exams-marks-results` | Brief: `0-requirements-15a-exams-datesheets.md` (section 21 "Part 15a-2 contract") | Part: **15a-2** | Surface: responsive web. **Built 2026-10-24.**

| Page | Route |
|---|---|
| **A13** | `/student/exams` |

Who sees it: A student whose class is at or above the class set in Exam settings (`studentFromClass`). Below it: "Your date sheet is shared with your parents."

## Purpose
The same view as A12 for the student own date sheet, syllabus and hall ticket. Read only.

## Content, top to bottom
The content of A12 without child tabs: the name and class line, the exam card with papers, countdown and changes, the Hall ticket card, Later exams, Results and report card.

## Rules and validation
- No read mark is written for a student.
- The ticket opens at `/student/exams/tickets/:ticketId` and logs preview, print and download as the student.

## States to build
Loading; error; not yet (below the class); no exam; not shared; ok; Light and Dark.

## Locked fields
Anything the person may not change is shown disabled with the reason from the server (`readOnlyReason`), not hidden.

## Responsive and accessibility
375: cards in one column, buttons wrap, dialogs full width. 768: two columns where there is room. 1024 and up: the wide layout. No horizontal page scroll at 375, 768, 1440 and 1920. Targets are 44 px; one `h1`; status is text plus colour; errors use `role="alert"`; light and dark follow the tokens.
