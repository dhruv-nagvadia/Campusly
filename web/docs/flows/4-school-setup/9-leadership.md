# 9. Leadership

Flow folder: `4-school-setup` | Brief: `0-requirements.md` | SRS: Phase 4 | Surface: client web staff app (1440 x 900), with sidebar

## Purpose
Principal card, other leaders with role, scope, since date and mobile, and Past principals.

## Entry and exit
- Comes from: 6 School profile; sidebar School > Leadership
- Goes to: 10 Assign, 11 Replace, 12 Add leader

## Fields and content
- Principal card: name, since, mobile, Replace; or Not assigned with Assign Principal
- Table Vice Principal, Section Heads and Coordinators: name, role, scope, since, mobile, Remove
- Past principals list with from and to dates

## Rules and validation
- Principal cannot be removed, only replaced
- Principal role cannot replace self
- Vice Principal and Coordinator see no buttons

## States to draw
Default, no Principal, none yet leaders, Principal view, read-only.

## Locked fields
None.

## Exact copy
- Empty: No Principal yet. Assign one so the school can finish setup.
- None: None yet.

## Components
App shell, card, table, avatar, badge, button, empty state.

## Research notes
Brief sections 4 to 7; SRS US-03/US-04 as listed in the brief.
