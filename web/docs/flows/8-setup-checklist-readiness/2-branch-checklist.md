# 2. Branch setup checklist

Flow folder: `8-setup-checklist-readiness` | Brief: `0-requirements.md` | SRS: Phase 11 | Surface: client web staff app (1440 x 900), with sidebar (School level), role Principal, Vice Principal, Administrative Officer, Trustee Owner / Full

## Purpose
One school's 10 steps with status, a fact line, dependency locks and the next step.

## Entry and exit
- Comes from: 1 (school card, Continue), sidebar Setup checklist, school Dashboard
- Goes to: the screen of each step (Flow 4 School profile and Leadership, Flow 5 Departments and Staff, Flow 6 Academic years, Classes, Subjects, Flow 7 Teacher allocation, Bell schedules, Timetable), 3 Copy setup, 4 Structure check

## Fields and content
- Header: title "Branch setup checklist", school name, line "N of 10 steps done. Steps unlock in order." with progress bar, buttons Continue: <step>, Check structure, Copy setup (Owner and Full only)
- Steps in order: Branch profile, Assign Principal, Departments and heads, Add staff, Academic year and calendar, Classes and divisions, Subjects and periods per week, Teacher allocation, Bell schedules, Timetables. Each: number, name, one fact line (for example "86 active staff, 52 teachers", "14 subject-divisions without a teacher"), status mark, button (Open, Continue, Fix) or lock with reason (for example "Needs Academic year and calendar")
- Status label at top: Setting up, Structure ready (date) or Needs attention (what changed)

## Rules and validation
- Dependencies as in the brief section 4; only real dependencies lock a step
- First unlocked Pending step is "next" and carries Continue
- "!" and Fix for non-blocking gaps (Branch profile without UDISE); later steps are not locked by it
- A Done step that falls back shows Pending with the new count
- All 10 Done: no Continue button, label Structure ready
- Principal sees only own school; Copy setup is hidden for Principal

## States to draw
Default (4 of 10), Principal view, Needs attention, Structure ready.

## Locked fields
- Locked rows: no button, reason line

## Exact copy
- {N} of 10 steps done. Steps unlock in order.
- Continue: {step}
- Locked: Needs {step} first
- Structure ready on {date}
- Needs attention: {step} is no longer complete

## Components
App shell, page header, progress bar, list item row, badge, button, alert, empty state.

## Research notes
Brief sections 4 to 10; SRS Phase 11.

## Built (2026-10-18)
Routes `/schools/:schoolId/setup` and `/school/setup` (menu), page `src/features/setup/pages/BranchChecklistPage.tsx`, rows in `parts/StepRow.tsx`. A trustee sees a breadcrumb back to Setup. The first Pending unlocked step carries "Continue" and a "Next" badge; a Done step "View"; a "!" gap "Fix" with a warning icon; a Locked row shows its reason and a quiet "Open" that leads to screen 5. Actions in the header: Continue: step, Check structure (Trustee Owner or Full, Principal), Copy setup (Trustee Owner or Full). The label "Structure ready on {date}" or "Needs attention: {step} is no longer complete" shows above the progress card.
