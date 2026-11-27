# 7. Enrolment history tab

Flow folder: `9-student-records-import` | Brief: `0-requirements.md` | SRS: Phases 12, 13 | Surface: client web staff app (1440 x 900), with sidebar (School level)

Role: All staff roles with student view

## Purpose
Show every academic year of the student with class, division, roll number and status.

## Entry and exit
- Comes from: 3 (Enrolment history tab)
- Goes to: nothing (read only)

## Fields and content
- Timeline or table, newest first: academic year, class and division, roll no., status, date range, reason
- Division changes inside a year show both divisions with date ranges

## Rules and validation
- Closed year rows are read-only
- Only one Active enrolment per year

## States to draw
Default (3 years), New student (one row), Division change.

## Locked fields
- None

## Exact copy
- Enrolment history
- <year> · <class>-<division> · Roll <no.>
- From <date> to <date>

## Components
Timeline item, table, badge.

## Research notes
Brief sections 3 to 10; SRS Phases 12 and 13.

## Built (2026-10-18)
Tab Enrolment history (`?tab=history`), part `src/features/students/parts/HistoryTab.tsx`. A timeline, newest year first: `<year> · <class>-<division> · Roll <no.>`, status badge, `From <date> to <date>`, the reason, and the divisions inside the year with their dates when the student moved. Rows of a Closed year are marked "Closed year, read only". A link to Divisions and roll numbers is shown to roles that can move students.
