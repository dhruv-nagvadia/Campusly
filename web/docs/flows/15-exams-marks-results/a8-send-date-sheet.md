# A8. Send the date sheet (dialog of A7)

Flow folder: `15-exams-marks-results` | Brief: `0-requirements-15a-exams-datesheets.md` (section 21 "Part 15a-2 contract") | Part: **15a-2** | Surface: responsive web. **Built 2026-10-24.**

| Page | Route |
|---|---|
| **A8** | `?dialog=send on A7` |

Who sees it: The exam cell inside scope. In Block mode (Exam settings) only the Principal can send with short notice.

## Purpose
Show what the families will get and how many, and send the date sheet of one class. Nothing goes out until Send is pressed.

## Content, top to bottom
1. Title "Send the date sheet of Class 7".
2. The line "Half-yearly will go to 38 families and to 38 students in the app."
3. The message the families get, as text.
4. Quiet hours note when it is night: the app shows it at once, WhatsApp and SMS go out later.
5. Warnings: short notice (with the reason box, 10 to 200 characters), blocked (Block mode, not the Principal).
6. A checkbox "N papers have no syllabus. Send anyway." when needed.
7. Buttons Cancel and "Send to N families".

## Rules and validation
- The Send button stays disabled with the reason in words until every condition holds: Current year, every paper dated, the box ticked, the reason written.
- Sending twice does the same once (`clientRequestId`).
- On success the toast says "Date sheet sent to 38 families and to 38 students in the app." and the dialog closes.

## States to build
Loading preview; error with Try again; short notice; blocked; no syllabus; sending busy; failure inside the dialog; Light and Dark; full width on a phone.

## Locked fields
Anything the person may not change is shown disabled with the reason from the server (`readOnlyReason`), not hidden.

## Responsive and accessibility
375: cards in one column, buttons wrap, dialogs full width. 768: two columns where there is room. 1024 and up: the wide layout. No horizontal page scroll at 375, 768, 1440 and 1920. Targets are 44 px; one `h1`; status is text plus colour; errors use `role="alert"`; light and dark follow the tokens.
