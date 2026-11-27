# 12. Families list

Flow folder: `9-student-records-import` | Brief: `0-requirements.md` | SRS: Phases 12, 13 | Surface: client web staff app (1440 x 900), with sidebar (School level)

Role: Administrative Officer, Office staff, Principal

## Purpose
Answer a parent quickly and see families with two or more children here.

## Entry and exit
- Comes from: 1 (Families)
- Goes to: 3 student profile, 4 Family tab

## Fields and content
- Counters: Families, With 2 or more children here, Guardians
- Search by guardian name, child name or mobile
- Rows: family ID, name, guardians (primary first), children with class and division, address

## Rules and validation
- Mobile masked for Office staff without the right
- Click a child opens 3

## States to draw
Default, No match, Empty.

## Locked fields
- None

## Exact copy
- Families
- Families
- With 2 or more children here
- Guardians
- No families match.

## Components
KPI tile, table toolbar, table, avatar group, empty state.

## Research notes
Brief sections 3 to 10; SRS Phases 12 and 13.

## Built (2026-10-18)
Route `/schools/:schoolId/families` (menu redirect `/school/families`), page `src/features/students/pages/FamiliesPage.tsx`. Counters (Families, With 2 or more children here, Guardians), search from 3 letters (family, guardian or child name, mobile; roles without identifiers need the full 10 digits and see masked mobiles). Table from 1024px, cards below, 25 per page. Each row: family name and ID, guardians with the primary tagged, children as chips (class-division, status) that open the profile, address. States: loading, error, no match (Clear search), no families.
