# 6. Subjects tab (elective choices)

Flow folder: `9-student-records-import` | Brief: `0-requirements.md` | SRS: Phases 12, 13 | Surface: client web staff app (1440 x 900), with sidebar (School level)

Role: Administrative Officer, Principal, Coordinator

## Purpose
Record which elective each student takes so timetable, attendance and exams use the right group.

## Entry and exit
- Comes from: 3 (Subjects tab)
- Goes to: Flow 7 elective blocks (read)

## Fields and content
- Compulsory subjects of the class (read only)
- One card per elective group of the class (Flow 6): group name, choose-N, select of subjects
- Save

## Rules and validation
- Choice count must equal the group's choose-N
- Subject must belong to the group
- Closed year: read-only banner
- Choice change in a locked timetable year logs and warns that the division timetable may need a re-check

## States to draw
Default, Not chosen (warning), Read only (closed year).

## Locked fields
- Whole tab Disabled in closed year with banner

## Exact copy
- Subjects
- Compulsory subjects
- Choose <n> of <m>
- Pick the elective for each group
- Saved

## Components
Card, select, alert, badge, button.

## Research notes
Brief sections 3 to 10; SRS Phases 12 and 13.

## Built (2026-10-18)
Tab Subjects (`?tab=subjects`), part `src/features/students/parts/SubjectsTab.tsx`. Compulsory subjects as a read-only list; one card per elective group of the class with "Choose <n> of <m>" (a select when n is 1, ticks when n is more). A warning shows how many groups have no choice. Save is enabled only after a change and checks the count in the browser and on the server. A published timetable gets the warning "the division timetable may need a re-check" after saving. In a Closed year or for a role that cannot edit, the whole tab is disabled with the reason; the server also refuses a Left student (`STUDENT_LEFT`). A student with no class this year gets a note instead of the cards.
