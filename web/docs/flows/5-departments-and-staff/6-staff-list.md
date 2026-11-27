# 6. Staff list

Flow folder: `5-departments-and-staff` | Brief: `0-requirements.md` | SRS: Phase 6 | Surface: client web staff app (1440 x 900), with sidebar

## Purpose
Directory of every employee with search, filters, counts and entry to add or import.

## Entry and exit
- Comes from: sidebar Staff
- Goes to: 7 Add staff, 8 Staff profile (row), 10 Import staff

## Fields and content
- Page header: title Staff, counts line (86 active, 52 teaching, 4 invites not yet accepted), buttons Import, Add staff
- Filters: Department, Designation, Employment type, Status (Active, On notice, Left), App access; search by name, code or mobile
- Table: Code, Name (avatar), Designation, Department, Mobile, Type, Joined, App access badge, Status
- Pagination

## Rules and validation
- Left staff hidden by default (Status filter)
- Shared number tag next to mobile
- Police verification Missing badge where required

## States to draw
Default, empty (no staff), no results, View only (Add and Import disabled), Left filter.

## Locked fields
- View only: Add staff and Import Disabled, reason: Your role can only view staff

## Exact copy
- No staff yet. Add your first staff member or import a list.

## Components
App shell, page header, table toolbar, table row, filter chip, search field, badge, pagination, empty state, button.

## Research notes
Brief sections 4 to 9; SRS US-05/US-06 as listed in the brief.
