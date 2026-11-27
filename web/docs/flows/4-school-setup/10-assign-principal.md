# 10. Assign Principal

Flow folder: `4-school-setup` | Brief: `0-requirements.md` | SRS: Phase 4 | Surface: client web staff app (1440 x 900), with sidebar

## Purpose
Drawer to choose an existing staff member or invite a new person as Principal.

## Entry and exit
- Comes from: 9 Leadership
- Goes to: 9 with success message

## Fields and content
- Radio: Existing staff member, Invite someone new
- Staff select, or Full name and Mobile
- Effective date (default today)

## Rules and validation
- Valid 10-digit mobile; existing mobile reuses the person; one person may be Principal of several schools
- Scope fixed Whole school (Disabled)

## States to draw
Default, invite new, errors.

## Locked fields
Scope.

## Exact copy
- Success: Aarav Sharma is now Principal. They get an app invite.
- Scope helper: The Principal always covers the whole school.

## Components
Side panel, radio, select, text field, phone input, date field, button.

## Research notes
Brief sections 4 to 7; SRS US-03/US-04 as listed in the brief.
