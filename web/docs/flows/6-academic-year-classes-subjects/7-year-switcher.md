# 7. Year switcher

Flow folder: `6-academic-year-classes-subjects` | Brief: `0-requirements.md` | SRS: Phase 7 | Surface: client web staff app (1440 x 900), School-level sidebar, role Principal

## Purpose
Top-bar selector that sets the year for every yearly screen.

## Entry and exit
- Comes from: any yearly screen
- Goes to: same screen for the chosen year

## Fields and content
- Menu: 2027-28 Upcoming, 2026-27 Current, 2025-26 Closed (newest first)
- Label with year name and status when not Current

## Rules and validation
- Defaults to Current on sign-in; choice kept per user

## States to draw
Open menu, non-current year label.

## Locked fields
- None

## Exact copy
- Viewing 2025-26 (Closed)

## Components
Top bar, dropdown menu, badge.

## Research notes
Brief sections 3 to 8; SRS US-07 and US-08 as listed in the brief.
