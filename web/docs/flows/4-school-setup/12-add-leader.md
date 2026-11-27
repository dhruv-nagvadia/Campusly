# 12. Add leader

Flow folder: `4-school-setup` | Brief: `0-requirements.md` | SRS: Phase 4 | Surface: client web staff app (1440 x 900), with sidebar

## Purpose
Drawer for a Vice Principal, Section Head or Coordinator with a scope.

## Entry and exit
- Comes from: 9 Leadership
- Goes to: 9

## Fields and content
- Role select, person (existing or invite new), Scope select (Whole school, Pre-primary, Primary 1-5, Middle and Secondary 6-10, Senior Secondary 11-12, custom range)

## Rules and validation
- Same person cannot hold the same role twice; Pre-primary hidden if no such class; custom range from the school classes

## States to draw
Default, errors (Already in this role, Choose a staff member).

## Locked fields
None.

## Exact copy
- Error: Already in this role.

## Components
Side panel, select, radio, text field, button.

## Research notes
Brief sections 4 to 7; SRS US-03/US-04 as listed in the brief.
