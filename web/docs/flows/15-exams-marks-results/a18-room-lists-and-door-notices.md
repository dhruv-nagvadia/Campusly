# A18. Room lists, door notices and the roster (print)

Flow folder: `15-exams-marks-results` | Brief: `0-requirements-15a-exams-datesheets.md` (section 22 "Contract and routes as written (15a-3)") | Part: **15a-3** | Surface: responsive web, A4 print. **Contract written 2026-10-24, not built yet.**

| Page | Route |
|---|---|
| **A18** | `/schools/:schoolId/exams/seating/print?exam=&kind=room_list|door_notice|roster&sitting=&date=&room=` |

Who sees it: exam cell, Principal, Vice Principal and the Administrative Officer. It opens from A15 (Room lists, Door notices) and A16 (Roster).

## Purpose
Give the office the pages to print: the list of students of each room, the notice for each door, and the invigilation roster.

## Content
- **Room list** (one A4 page per room and sitting): school name and logo, exam, term and year, date and time, room and floor, the classes, a table of seat, roll, student name, admission number and class and division in seat order, the invigilators, the total, and "Plan version 2, Final". A Draft plan prints "This plan is a draft." under every page.
- **Door notice** (large type, one page per room and sitting): exam, date and time, room, and for each class and division the roll number ranges ("7-A: roll 1 to 12, 25 to 36"). **No student names and no admission numbers.**
- **Roster** (A4, by date and room): sittings with rooms and invigilators, reserves, and the duty count per teacher.
- On screen a toolbar with the kind switch, the exam, the date or sitting, the room, **Print** and **Back**; the toolbar is hidden when printing.

## Rules and validation
- A student who left after the plan was made is not printed.
- Rolls that follow each other are joined ("1 to 12").
- Print writes an audit line; names are only on the room list.
- Nothing to print shows "No plan for this sitting yet." with a link to A15.

## States to build
Loading; error with Try again; no access; no plan; Draft plan; Final plan; one room; all rooms; the roster with unfilled duties marked "Unfilled"; print preview at A4; Light and Dark (print is always light).

## Locked fields
Nothing here is editable.

## Responsive and accessibility
375: the preview scales to the width and the toolbar stacks. 768 and up: the page is shown at A4 width. No horizontal page scroll at 375, 768, 1440 and 1920. Targets are 44 px; one `h1` on screen; `@media print` uses the print tokens only (no raw sizes outside `tokens.css`).

## As built (UI, 2026-10-24)
- Files: `pages/SeatingPrintPage.tsx`, parts `PrintSheets` (`RoomListSheet`, `DoorNoticeSheet`, `RosterSheet`); css `seatingPrint.module.css`. The toolbar (kind tabs, exam, sitting or date, room, **Print**, **Back**) is inside `.no-print`.
- A sheet is always black on white (system colour keywords with `color-scheme: light`), also in Dark, and has the A4 width on screen (`max-width: 210mm`, shrinks to the screen). The page break after each sheet and the A4 `@page` are in the css; sizes are tokens, so the door notice uses the largest token (32 px) for the room name.
- The **Sitting** select has "The whole exam", "All sittings on <date>" and each sitting; the **Room** select is on for one sitting. The roster has a Date select. Print writes the audit line (`POST /seating/print-log`) and then opens the print dialog; the Print button is closed with the reason when nothing can be printed.
- The roster sheet marks an unfilled duty with the word "Unfilled" and ends with the duties per teacher. The door notice lists "7-A: roll 1 to 12, 25 to 36" and no student names.
