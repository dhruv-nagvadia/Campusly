# A10. Hall tickets

Flow folder: `15-exams-marks-results` | Brief: `0-requirements-15a-exams-datesheets.md` (section 21 "Part 15a-2 contract") | Part: **15a-2** | Surface: responsive web. **Built 2026-10-24.**

| Page | Route |
|---|---|
| **A10** | `/schools/:schoolId/exams/:examId/tickets?class=` |

Who sees it: The exam cell makes tickets. The Principal, the Vice Principal and the Administrative Officer print. The class teacher sees the own division. The Trustee reads. Parents and students cannot open it.

## Purpose
Make the hall tickets of a class once its date sheet is Sent, see who has a missing detail, and open any ticket as the family sees it.

## Content, top to bottom
1. Header "Hall tickets"; buttons **Export missing details** and **Generate for all N students**.
2. Class tabs with the count of missing details.
3. Banners: read only reason; "Hall tickets are made after the date sheet is sent." with a link to the date sheet.
4. Four tiles: Students, Tickets made, Not made yet, With a missing detail.
5. Card **Preview for**: search by admission number or name, a link to the ticket the family sees.
6. Table from 1024 and cards below: roll, student, admission number, division, ticket status (Version N or Not made, Roll number missing, Photo missing), Open.
7. Card "Hall tickets with missing details".

## Rules and validation
- A missing roll number means no ticket (the student is listed); a missing photo only warns.
- Generating twice makes nothing new ("Made 0 hall tickets, 39 already existed, 1 student has no roll number.").
- A new date sheet version replaces the tickets of the class; old codes then say "Replaced by a newer version".
- Hall tickets are never held for fees.

## States to build
Loading; error; class not sent; no students; read only; generate busy and done; lookup with no match; Light and Dark; 375 / 768 / 1440 / 1920.

## Locked fields
Anything the person may not change is shown disabled with the reason from the server (`readOnlyReason`), not hidden.

## Responsive and accessibility
375: cards in one column, buttons wrap, dialogs full width. 768: two columns where there is room. 1024 and up: the wide layout. No horizontal page scroll at 375, 768, 1440 and 1920. Targets are 44 px; one `h1`; status is text plus colour; errors use `role="alert"`; light and dark follow the tokens.
