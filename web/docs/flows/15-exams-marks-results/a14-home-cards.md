# A14. Home cards (exam cell, teacher, parent)

Flow folder: `15-exams-marks-results` | Brief: `0-requirements-15a-exams-datesheets.md` (section 21 "Part 15a-2 contract") | Part: **15a-2** | Surface: responsive web. **Built 2026-10-24.**

| Page | Route |
|---|---|
| **A14** | `/home (cards inside the Home page)` |

Who sees it: The card "Exams and date sheets" for the Principal, Vice Principal, Coordinator, Section Head, teacher and Administrative Officer; "Next exam" for a Parent. Other roles get nothing and the page asks nothing.

## Purpose
Tell the exam cell what is not sent yet, tell a teacher the next exam of the own classes and tell a parent the next exam of the child.

## Content, top to bottom
1. Exam cell card: the lines from the server (for example "Half-yearly starts in 12 days. 2 date sheets are not sent."), tags (sent, in draft, not started, not sent although the exam is near, hall tickets with a missing detail), buttons Date sheet and Hall tickets.
2. Teacher card: the next exam and a link to the date sheet.
3. Parent card: the exam, the child, the countdown, whether the hall ticket is ready, the latest change, button "Open the date sheet".

## Rules and validation
- A 403 or 404 from the server leaves the card out (no error shown on Home).
- The parent card reads with `peek=1`, so Home does not count as the family opening the Exams tab.

## States to build
Loading (small skeleton); no exam with dates; card shown; role with no card; Light and Dark.

## Locked fields
Anything the person may not change is shown disabled with the reason from the server (`readOnlyReason`), not hidden.

## Responsive and accessibility
375: cards in one column, buttons wrap, dialogs full width. 768: two columns where there is room. 1024 and up: the wide layout. No horizontal page scroll at 375, 768, 1440 and 1920. Targets are 44 px; one `h1`; status is text plus colour; errors use `role="alert"`; light and dark follow the tokens.
