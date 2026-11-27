# 13. My class (Class teacher)

Flow folder: `9-student-records-import` | Brief: `0-requirements.md` | SRS: Phases 12, 13 | Surface: client web staff app (1440 x 900), with sidebar (School level)

Role: Class teacher

## Purpose
Know own students without private data, and confirm the roll list.

## Entry and exit
- Comes from: Teacher app and web Home; Roll list ready notification
- Goes to: 3 limited profile

## Fields and content
- Header: class and division, strength, lock status
- Table: roll no., name, date of birth, guardian names, masked mobile, medical or CWSN alert (red)
- Buttons Confirm list, Report a problem (note)
- Not a class teacher this year: message

## Rules and validation
- No Aadhaar, income or category
- Confirm only when roll numbers are applied; shows "Confirmed by <teacher> on <date>"
- Report sends a note to the Coordinator and the division stays Not locked

## States to draw
Default (not confirmed), Confirmed, Report modal, Not a class teacher.

## Locked fields
- None

## Exact copy
- My class
- Confirm list
- Report a problem
- You are not a class teacher this year.
- Confirmed by <teacher> on <date>

## Components
App shell, table, badge, button, modal, empty state.

## Research notes
Brief sections 3 to 10; SRS Phases 12 and 13.

## Built (2026-10-18)
Route `/schools/:schoolId/my-class` (menu redirect `/school/my-class`), page `src/features/placement/pages/MyClassPage.tsx`. Lists students in the teacher's assigned divisions with roll numbers, masked parent contact numbers, medical alerts, CWSN badges, "Confirm list" button (saves teacher name and timestamp), and "Report a problem" modal to flag discrepancies to school administration.

