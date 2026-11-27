# 6. Side menu marks

Flow folder: `8-setup-checklist-readiness` | Brief: `0-requirements.md` | SRS: Phase 11 | Surface: client web staff app (1440 x 900), School-level sidebar; all school-level roles

## Purpose
Show the next step and locked steps in the menu so the Principal sees the order without opening the checklist.

## Entry and exit
- Comes from: all school-level screens
- Goes to: the step screen or 5 Locked step

## Fields and content
- A menu item "Setup checklist" under OVERVIEW with the count "N of 10"
- Setup step items carry a mark: "next" (accent badge) on the next step, "locked" (lock icon) on locked steps; Done steps carry no mark
- Hover text: "Next step" / "Locked: finish <step> first"

## Rules and validation
- Marks follow the checklist status exactly
- A locked item still opens (to 5) so nobody is stuck

## States to draw
Menu with next on Classes and divisions and locked on Subjects, Teacher allocation, Bell schedules, Timetable.

## Locked fields
- None

## Exact copy
- next
- locked
- Setup checklist

## Components
Sidebar item (Count badge, lock icon): AppShell supports an item badge; the lock icon variant is still to add.

## Research notes
Brief sections 4 to 10; SRS Phase 11.

## Built (2026-10-18)
`src/components/layout/AppShell.tsx` (`setupMark`) and `src/app/navigation.ts` (`stepItem`, `isChecklist`). The Setup checklist item stays first in the School setup group (screen doc said OVERVIEW; the group is School setup) and now points to `/school/setup`. Marks: "N of 10" on Setup checklist, "next" on the next step, a lock icon on locked steps, hover text as in the copy list. Collapsed sidebar: icons only, the hover text carries the mark. The lock variant of a sidebar item is built.
