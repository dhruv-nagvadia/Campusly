# A12. Parent Exams tab

Flow folder: `15-exams-marks-results` | Brief: `0-requirements-15a-exams-datesheets.md` (section 21 "Part 15a-2 contract") | Part: **15a-2** | Surface: responsive web. **Built 2026-10-24.**

| Page | Route |
|---|---|
| **A12** | `/parent/exams?child=` |

Who sees it: A parent, for the own children. Opening the page records that the family has seen the date sheet.

## Purpose
Show the next exam of a child: the papers, the countdown, what changed, the hall ticket and what is coming later.

## Content, top to bottom
1. Header "Exams".
2. Child tabs when there are two or more, and the line with the name, class and year.
3. The exam card: name and dates, the countdown badge (12 days to go, Today, Started, Over), "Date sheet version 2, sent 14 Oct", a card per paper with the date tile, time, report by, room, the syllabus (or "Covered so far") and the Moved tag.
4. Changes list.
5. Side cards: Hall ticket (Open the hall ticket, or "The hall ticket is not ready yet."), Later exams, Results and report card ("No results published yet.").

## Rules and validation
- States: ok, no child ("No child is linked to this mobile number. Ask the school office."), no year, no exam, not shared ("The next exam's date sheet has not been shared yet."), closed year.
- When no exam is upcoming the latest Sent exam shows as Over.
- An unknown child in the address answers "We could not find that child." with a link to the first child.

## States to build
Loading; error; every state above; two children; ticket ready, not ready, updated; Light and Dark; 375 / 768 / 1440 / 1920.

## Locked fields
Anything the person may not change is shown disabled with the reason from the server (`readOnlyReason`), not hidden.

## Responsive and accessibility
375: cards in one column, buttons wrap, dialogs full width. 768: two columns where there is room. 1024 and up: the wide layout. No horizontal page scroll at 375, 768, 1440 and 1920. Targets are 44 px; one `h1`; status is text plus colour; errors use `role="alert"`; light and dark follow the tokens.
