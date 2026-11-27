# 3. Add or edit designation

Flow folder: `5-departments-and-staff` | Brief: `0-requirements.md` | SRS: Phase 5 | Surface: client web staff app (1440 x 900), with sidebar

## Purpose
Create or edit a designation with level, manager, default role, login and flags.

## Entry and exit
- Comes from: 1 (Add designation, row action Edit)
- Goes to: 1 on Save; if the default role changed and staff hold it, Alert asks Apply to existing holders

## Fields and content
- Name, Department, Level 1 to 6 (default 4), Reports to (any designation or Top of school), Default access role, App login Yes or No, Teaching Yes or No, Police verification required Yes or No
- Info line: how many staff hold it

## Rules and validation
- Name unique in the school; loop refused: This would create a loop
- Reports to a more junior level: Warning only
- App login No sets role to No login
- Principal and Leadership roles only for Principal or trustees
- Designation with active staff cannot be deleted

## States to draw
Add, Edit with holders (apply-to-existing alert), error (loop), role not allowed.

## Locked fields
- Principal and Leadership role options Disabled for HR and Office admin with reason: Only the Principal or a trustee can give this role

## Exact copy
- This would create a reporting loop
- Apply this role to the 6 people who hold it?

## Components
Side panel, scrim, text field, select, radio, alert, button.

## Research notes
Brief sections 4 to 9; SRS US-05/US-06 as listed in the brief.
