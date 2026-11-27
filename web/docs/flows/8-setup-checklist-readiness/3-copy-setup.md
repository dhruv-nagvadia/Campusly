# 3. Copy setup from an existing school

Flow folder: `8-setup-checklist-readiness` | Brief: `0-requirements.md` | SRS: Phase 11 | Surface: client web staff app (1440 x 900), modal over 1 or 2; role Trustee Owner / Full access only

## Purpose
Copy chosen setup items from one school of the Trust to a new school without typing again.

## Entry and exit
- Comes from: 2 (Copy setup), 1 (new school card)
- Goes to: 2 (result and updated checklist)

## Fields and content
- Step 1: Source school select (other schools of the Trust)
- Step 2: Items with tick boxes and counts: departments and designations, academic year dates and holidays, classes and divisions, subjects and periods per week, bell schedules, timetable rules
- Note: "Staff, heads, Principal, teacher allocation and timetables are never copied."
- Footer: Cancel, Copy
- Result: Copied list with counts, Skipped list with reasons ("Not copied: already has data", "Classes 9 to 12 are outside this school's class range")

## Rules and validation
- Source and target are different schools of the same Trust; at least one item ticked
- Items with no data in the source are Disabled with reason
- Target item that already has data is skipped and listed
- Logged: source, target, items; Principal of the new school notified

## States to draw
Choose source and items (default), Result with skips, Error (no item ticked, static).

## Locked fields
- Items with no data: Disabled, reason shown

## Exact copy
- Copy setup from an existing school
- Staff, heads, Principal, teacher allocation and timetables are never copied.
- Pick at least one item
- Not copied: already has data
- Setup copied from {source school}. Review departments, classes and subjects.

## Components
Modal (Form), select, checkbox, list item, alert, badge, button.

## Research notes
Brief sections 4 to 10; SRS Phase 11.

## Built (2026-10-18)
Modal `src/features/setup/parts/CopySetupModal.tsx` opened from screen 2. Source select, one checkbox per item with its count, items the source has none of disabled with the reason, an item the school already has marked "Not copied: already has data" (it is still skipped if ticked). "Pick at least one item" shows inline. The result lists Copied and Skipped with reasons and a toast. The principal is not notified (no notifications yet). What is copied and skipped: brief section 13 item 11.
