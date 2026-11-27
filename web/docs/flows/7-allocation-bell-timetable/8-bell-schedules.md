# 8. Bell schedules

Flow folder: `7-allocation-bell-timetable` | Brief: `0-requirements.md` | SRS: Phase 10 | Surface: client web staff app (1440 x 900), School-level sidebar, role Principal or Coordinator with the timetable right

## Purpose
School day definitions with timelines, including seasons.

## Entry and exit
- Comes from: sidebar SETUP > Bell schedules
- Goes to: 9 New or edit, 10 Delete

## Fields and content
- Header with year, buttons New schedule, Copy from last year
- Cards: name, applies to, days, number of periods, first start to last end, valid from and until badge, "2nd and 4th Saturday off" badge when the Flow 6 Saturday rule says so, timeline bar of slots (A assembly, P period, B break, Lunch, Z zero period, E extra class; legend line under the cards), buttons Edit, Delete
- Empty: No bell schedules for 2026-27, button Create standard schedules

## Rules and validation
- Two schedules for the same classes and days only when valid dates do not overlap
- Closed year read-only
- A class without weekday schedule is flagged

## States to draw
Default (Primary Mon-Fri, Middle and Secondary Mon-Fri, Saturday, Winter Mon-Fri), Empty, View only.

## Locked fields
- View only: header buttons and Edit and Delete hidden, Info alert gives the reason

## Exact copy
- No bell schedules for 2026-27
- Standard schedules created. Edit them to match your school.
- Valid 15 Oct 2026 to 15 Feb 2027

## Components
App shell, page header, card, badge, timeline bar, button, empty state.

## Research notes
Brief sections 3 to 8 and 10; SRS Phase 10.
