# 6. School profile

Flow folder: `4-school-setup` | Brief: `0-requirements.md` | SRS: Phase 3 | Surface: client web staff app (1440 x 900), with sidebar

## Purpose
One page for a school: details, classes and boards, identifiers, timings and numbering, leadership summary, status and Go Live readiness.

## Entry and exit
- Comes from: 1 Schools list; success of wizard
- Goes to: 7 Edit school details, 8 School settings, 9 Leadership, 13 Mark Live, 14 Archive

## Fields and content
- Header: school name, code, status badge; actions Edit details, Mark Live, menu with Archive (Owner)
- Cards: Details, Boards and classes (range list), Identifiers (UDISE missing badge), Timings and numbering, Leadership (Principal and leaders count), Status and checklist

## Rules and validation
- Principal view: Edit details limited, Archive hidden
- UDISE empty: badge UDISE missing
- Archived: all read-only with banner

## States to draw
Default Setting up (UDISE missing), Live, Archived, Principal view, read-only role.

## Locked fields
Short code locked once numbers are issued (Disabled in edit).

## Exact copy
- Banner archived: This school is archived and read-only.

## Components
App shell, page header, card, key-value row, badge, list item, progress bar, button, alert.

## Research notes
Brief sections 4 to 7; SRS US-03/US-04 as listed in the brief.
