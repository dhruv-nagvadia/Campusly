# 14. Archive and restore school

Flow folder: `4-school-setup` | Brief: `0-requirements.md` | SRS: Phase 3 | Surface: client web staff app (1440 x 900), with sidebar

## Purpose
Owner only. Archive a closed school, or restore it.

## Entry and exit
- Comes from: 6 School profile menu
- Goes to: 1 Schools list

## Fields and content
- Archive modal: The school becomes read-only and disappears from daily use. All data is kept and an Owner can restore it.
- Blocked state lists what to clear: 312 active students, 14 fee dues
- Restore modal

## Rules and validation
- Blocked while students or dues are active; button hidden for non-Owners

## States to draw
Archive confirm, blocked, restore.

## Locked fields
None.

## Exact copy
- Blocked: Clear these first: 312 active students, 14 open fee dues.

## Components
Modal, alert, list item, button.

## Research notes
Brief sections 4 to 7; SRS US-03/US-04 as listed in the brief.
