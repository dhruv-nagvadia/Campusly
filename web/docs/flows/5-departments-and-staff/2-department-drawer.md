# 2. Add or rename department

Flow folder: `5-departments-and-staff` | Brief: `0-requirements.md` | SRS: Phase 5 | Surface: client web staff app (1440 x 900), with sidebar

## Purpose
Create a custom department or rename one in a side panel.

## Entry and exit
- Comes from: 1 (Add department, row action Rename)
- Goes to: 1 on Save, saved message

## Fields and content
- Name (required), Head of department (optional), Applies to (This school, or All schools of the Trust for Owner and Full access)
- Buttons Save, Cancel

## Rules and validation
- Name unique in the school, any letter case: Already exists
- Template departments: Name editable, no delete
- Scope option shown only to Owner and Full access

## States to draw
Add (empty), Rename (filled), error (name exists).

## Locked fields
- Scope field Disabled for school roles with reason: Only a trustee can create Trust departments

## Exact copy
- Already exists in this school
- Department saved

## Components
Side panel, scrim, text field, select, radio, button.

## Research notes
Brief sections 4 to 9; SRS US-05/US-06 as listed in the brief.
