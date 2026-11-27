# 1. Students list

Flow folder: `9-student-records-import` | Brief: `0-requirements.md` | SRS: Phases 12, 13 | Surface: client web staff app (1440 x 900), with sidebar (School level)

Role: Administrative Officer, Office staff, Principal, Vice Principal, Coordinator, Trustee (view)

## Purpose
Find any student in seconds and see what needs attention.

## Entry and exit
- Comes from: sidebar Students; Setup checklist
- Goes to: 3 Student profile, 2 Add student, 14 Import wizard, 15 Import history, 12 Families, 16 Divisions and roll numbers

## Fields and content
- Header: title "Students", subtitle with school and year, buttons Import from Excel, Add student (Administrative Officer, Principal)
- Four counters: Active students (girls, boys), Missing documents, APAAR ID not generated, Without a division
- Toolbar: search (name, admission number, parent mobile), filters Class, Division, Status (default Active), Category, Gender, RTE, CWSN
- Table: photo, name, admission no., class and division, roll no., primary guardian mobile (masked for Office staff), status, documents (x of y), alerts
- Footer: 25 rows per page, Previous, Next, page number

## Rules and validation
- Search from 3 letters; results within 1 second
- Class 7 and Division B shows only 7-B sorted by roll number
- Status Left or All shows students who left; default Active
- Office staff: no full identifiers, no Change status
- View only: Add and Import buttons Disabled with the reason

## States to draw
Default, No match (empty search), Empty (new school: no students, buttons Import and Add), View only, Filtered.

## Locked fields
- Add student and Import: Disabled for view-only roles with a reason line

## Exact copy
- Students
- Active students
- Missing documents
- APAAR ID not generated
- Without a division
- No students match. Change the filters, add a student or import a file.
- You have view-only access.

## Components
App shell, page header, KPI tile, table toolbar, table header and cells, filter chip, badge, empty state, pagination, button.

## Research notes
Brief sections 3 to 10; SRS Phases 12 and 13.

## Built (2026-10-18)
Route `/schools/:schoolId/students` (menu redirect `/school/students`), page `src/features/students/pages/StudentsListPage.tsx`. Four counter tiles (Active students with girls and boys, Missing documents, APAAR ID not generated, Without a division); the last three are buttons that filter the list (press again to clear). Search starts from 3 letters (name, admission number, parent mobile; office staff need the full number), filters Class, Division (after a class), Status (Active default), Gender, Category (disabled with a reason for roles without identifiers), RTE, Child with special needs, Clear filters. Table from 1024px, cards below; 25 per page with Previous and Next. Add student and Import from Excel are disabled with the reason when the role cannot add, the year is closed or the school is frozen, and the reason shows in a banner. States: loading, error with retry, new school (Import and Add), no match, view only. Links to Divisions, Families and Import history under the filters.
