# 2. Pick teacher

Flow folder: `7-allocation-bell-timetable` | Brief: `0-requirements.md` | SRS: Phase 9 | Surface: client web staff app (1440 x 900), School-level sidebar, role Principal or Coordinator with the timetable right

## Purpose
List shown when a matrix cell is opened: qualified teachers with current load and limit.

## Entry and exit
- Comes from: 1 (a cell)
- Goes to: 1 with the cell saved; 4 when the year has started

## Fields and content
- Search field, list rows: name, designation, load/limit, note (already a class teacher) or warning (would pass the limit)
- Footer: Not set, Show all teachers (only with the right)

## Rules and validation
- Year Upcoming: saves directly. Year Current: opens 4 for effective date and reason
- Teacher already class teacher elsewhere: confirm line

## States to draw
Default (subject cell), Class teacher cell, Over limit row.

## Locked fields
- None

## Exact copy
- (already a class teacher)
- Mehul Modi (21/32)
- Would pass the limit: 34/32
- No teacher has this subject in the profile

## Components
Dropdown menu or popover, list item, search field, badge.

## Research notes
Brief sections 3 to 8 and 10; SRS Phase 9.
