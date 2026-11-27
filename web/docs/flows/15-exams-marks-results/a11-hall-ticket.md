# A11. One hall ticket and the public check

Flow folder: `15-exams-marks-results` | Brief: `0-requirements-15a-exams-datesheets.md` (section 21 "Part 15a-2 contract") | Part: **15a-2** | Surface: responsive web. **Built 2026-10-24.**

| Page | Route |
|---|---|
| **A11** | `/schools/:schoolId/exams/tickets/:ticketId, /parent/exams/tickets/:ticketId, /student/exams/tickets/:ticketId, /public/hall-ticket/:token` |

Who sees it: Staff who may read the class, the parent of the child, the student; the check page is public (no sign-in).

## Purpose
Show, print and download one hall ticket, and let anyone check a printed ticket without learning the name.

## Content, top to bottom
1. Header with the student name, the exam and "Hall ticket version N"; buttons Download (plain text) and Print (browser print).
2. Badges Current or Replaced; for staff "Preview of what the family sees".
3. Banners: replaced, no roll number, error.
4. The ticket: school name and ids, exam, student facts (name, admission number, class and division, roll number, seat), photo box, the table of papers (subject, date, time, report by, room), instructions, date made, the check link and the Principal's line.
5. The public check: "Genuine hall ticket" with the exam, class and version, or "Not a current hall ticket"; never a student name.

## Rules and validation
- Opening writes a `preview` line to the ticket log; Print and Download write their own line first.
- A parent can open only the ticket of an own child; another ticket answers 404.
- Print hides the page chrome and prints the ticket in black on white.

## States to build
Loading; error; replaced; no roll number; public valid; public invalid; no code in the link; print; Light and Dark.

## Locked fields
Anything the person may not change is shown disabled with the reason from the server (`readOnlyReason`), not hidden.

## Responsive and accessibility
375: cards in one column, buttons wrap, dialogs full width. 768: two columns where there is room. 1024 and up: the wide layout. No horizontal page scroll at 375, 768, 1440 and 1920. Targets are 44 px; one `h1`; status is text plus colour; errors use `role="alert"`; light and dark follow the tokens.
