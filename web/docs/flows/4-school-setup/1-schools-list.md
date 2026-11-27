# 1. Schools list

Flow folder: `4-school-setup` | Brief: `0-requirements.md` | SRS: Phase 3 | Surface: client web staff app (1440 x 900), with sidebar

## Purpose
Every school of the Trust in one list so the Owner sees the whole Trust and opens any school. Entry to New school.

## Entry and exit
- Comes from: sidebar Schools; setup checklist step Create first school (flow 3)
- Goes to: 2 New school (Basics), 6 School profile (row click)

## Fields and content
- Page header: title Schools, subtitle, primary button New school
- Table: School (name, campus and management type), Code, Boards and medium, City, Staff, Divisions, Academic year (or Not created), Status badge (Setting up, Live, Archived)
- Filter chips: All, Setting up, Live, Archived; search by name or code
- Plan note: 2 of 3 schools used

## Rules and validation
- View only and Approver: New school disabled with reason Only an Owner or Full access can add schools
- Plan limit reached: New school disabled, Alert with link to Billing
- Principal sees only own school(s)
- Archived rows muted

## States to draw
Empty (no school, prompt), list with 3 schools, read-only role, plan limit reached, no search results.

## Locked fields
None.

## Exact copy
- Empty: No school yet. Add the first campus of your Trust.
- Limit: Your plan allows 3 schools. Upgrade to add more.

## Components
App shell, page header, table, table row, badge, filter chip, search field, button, alert, empty state.

## Research notes
Brief sections 4 to 7; SRS US-03/US-04 as listed in the brief.
