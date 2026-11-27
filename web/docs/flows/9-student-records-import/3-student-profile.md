# 3. Student profile (Student 360)

Flow folder: `9-student-records-import` | Brief: `0-requirements.md` | SRS: Phases 12, 13 | Surface: client web staff app (1440 x 900), with sidebar (School level)

Role: Principal, Administrative Officer, Office staff, Vice Principal, Trustee

## Purpose
See the whole child in one place before talking to a parent.

## Entry and exit
- Comes from: 1 Students list, 12 Families, 13 My class
- Goes to: tabs 4 to 8, 10 Change status, 2 (Edit)

## Fields and content
- Header: photo, name, class and division, roll no., admission no., primary guardian with mobile, status badge, tags RTE and Medical alert, buttons Edit, Change status
- Tabs: Overview, Family, Subjects, Enrolment history, Documents, Corrections and certificates, reserved tabs later (Fees, Attendance, Exams, Transport, Health)
- Overview: identity (DOB in figures and words), class, government IDs (Aadhaar as XXXX XXXX 1234), welfare, address, consent summary (purposes, date, wording version)

## Rules and validation
- Name, date of birth and gender fields show a pencil that opens Request correction (8), never direct edit
- View only: Edit, Upload, Change status Disabled
- Other school's student: not found
- Aadhaar never in full; no export

## States to draw
Default Active, Left, View only, Consent missing.

## Locked fields
- Name, DOB, gender: Disabled with "Changes need a correction request"

## Exact copy
- Overview
- Family
- Subjects
- Enrolment history
- Documents
- Corrections and certificates
- Name and date of birth changes need a correction request.

## Components
App shell, page header, tabs, card, key-value row, badge, avatar, button.

## Research notes
Brief sections 3 to 10; SRS Phases 12 and 13.

## Built (2026-10-18)
Route `/schools/:schoolId/students/:studentId` (tab in `?tab=`, default Overview), page `src/features/students/pages/StudentProfilePage.tsx` with `parts/OverviewTab.tsx`, `EditStudentDrawer.tsx`. Header: photo initials, name, class and division, roll, admission number, primary guardian with mobile, status badge, tags (RTE, CWSN, Medical alert, papers missing, Correction pending), buttons Change status and Edit (disabled with the reason when the role, year or school does not allow it). Overview cards: Identity (name, gender, date of birth in figures and words; each has a pencil that opens Request correction, or a "Correction pending" badge), Class and school, Government and welfare (Aadhaar as XXXX XXXX 1234; a sensitive value without consent shows "Consent needed" with Record consent; roles without identifiers see "Not shown to your role"), Address, Consent (purpose, guardian, method, date, wording version, Withdraw). Edit drawer: locked fields shown disabled with "Changes need a correction request" and "Never changes"; a "Consent needed" server answer shows an alert with Record consent. Reserved tabs (Fees, Attendance, Exams, Transport, Health) are not shown yet. Tabs are hidden for roles without access (Family, Documents, Corrections).
