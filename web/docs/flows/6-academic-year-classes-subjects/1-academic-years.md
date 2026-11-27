# 1. Academic years

Flow folder: `6-academic-year-classes-subjects` | Brief: `0-requirements.md` | SRS: Phase 7 | Surface: client web staff app (1440 x 900), School-level sidebar, role Principal

## Purpose
List of the school's academic years with status, and the entry to create the next one.

## Entry and exit
- Comes from: sidebar Settings > Academic years; year switcher link
- Goes to: 2 Academic year and calendar (row), 3 Create academic year

## Fields and content
- Header: title Academic years, button Create academic year
- Table: Year, Dates, Terms, School days, Status badge (Upcoming, Current, Closed, plus Reopened tag), Actions
- Rows: 2025-26 Closed, 2026-27 Current, 2027-28 Upcoming

## Rules and validation
- Names generated, not typed
- Closed years open read-only
- A year with data cannot be deleted

## States to draw
Default (3 years), Empty (No academic year yet), View only (button Disabled).

## Locked fields
- View only: Create academic year Disabled, reason: Your role can only view academic years

## Exact copy
- No academic year yet. Create 2026-27 to start.

## Components
App shell, page header, table, table row, badge, button, empty state.

## Research notes
Brief sections 3 to 8; SRS US-07 and US-08 as listed in the brief.
