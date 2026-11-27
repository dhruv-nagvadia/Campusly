# 4. Reporting lines

Flow folder: `5-departments-and-staff` | Brief: `0-requirements.md` | SRS: Phase 5 | Surface: client web staff app (1440 x 900), with sidebar

## Purpose
Tree of designations by reports-to, to check the structure.

## Entry and exit
- Comes from: 1 (Reporting lines)
- Goes to: 1 (Close), 3 (click a node)

## Fields and content
- Tree from Principal down; each node: designation, level, staff count
- Filter by department; legend for levels

## Rules and validation
- Read-only view; nodes with a warning (junior reporting) marked

## States to draw
Default, filtered to Academic, one warning node.

## Locked fields
- Whole screen read-only; edits happen in 3

## Exact copy
- Junior level reports here (warning)

## Components
Modal or large panel, tree nodes (Demo / Org node if missing), filter chip, badge, button.

## Research notes
Brief sections 4 to 9; SRS US-05/US-06 as listed in the brief.
