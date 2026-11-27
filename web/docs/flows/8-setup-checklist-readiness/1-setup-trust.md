# 1. Setup (Trust)

Flow folder: `8-setup-checklist-readiness` | Brief: `0-requirements.md` | SRS: Phase 11 | Surface: client web staff app (1440 x 900), with sidebar (Trust level), role Trustee Owner / Full access; Approver and View only read-only

## Purpose
Trust-level setup card and one card per school with progress, so the Trustee knows which school is ready and which is stuck.

## Entry and exit
- Comes from: sidebar Setup; Home; Welcome (Flow 3) after the first school exists
- Goes to: 2 Branch setup checklist (Continue or card), 3 Copy setup, Flow 3 screens (Trust profile, Trust documents, Agreement, Governance members), Flow 4 (Create school, Mark Live)

## Fields and content
- Header: title "Set up <Trust name>", subtitle, button New school (Owner and Full)
- Four counts: Schools (and how many Live), Active staff across schools, Divisions this year, Governance members (and invites pending)
- Trust-level card, 6 rows: Trust profile, Governance members, Branches (schools), Trust documents, Data processing agreement, First school Live. Each row: status mark (Done, Pending, Locked), name, one fact line (for example "PAN missing", "3 of 5 uploaded"), action button
- One card per school that is not archived: name, board(s), city, status (Live or Setting up), "N of 10 steps done", percentage bar, next step line, button "Continue: <step>", link Open checklist; label Structure ready (with date) or Needs attention
- Footer note: "Fees, students and admissions are added in Releases 2 and 3."

## Rules and validation
- Status is read from live data, never set by hand
- Archived schools are not shown or counted
- Trustee View only and Approver: everything visible, no change buttons, banner "You have view-only access."
- Percentage = Done steps / 10, rounded
- First school Live needs Branches Done and Mark Live (Flow 4)
- Trial blocked for non-payment: buttons Disabled as in Flow 3

## States to draw
Default (new Trust: no school), In progress (2 schools), All ready (both Structure ready), Needs attention on one school, View only.

## Locked fields
- Disabled buttons in View only with the banner reason

## Exact copy
- Set up {Trust name}
- Follow the steps in order. Each school has its own checklist; steps unlock when the ones they depend on are done.
- No school yet. Create your first school to continue.
- Fees, students and admissions are added in Releases 2 and 3.
- {N} of 10 steps done
- You have view-only access.

## Components
App shell, page header, alert, card, key-value row (counts as KPI tile), list item row, badge, progress bar, button, empty state.

## Research notes
Brief sections 4 to 10; SRS Phase 11.

## Built (2026-10-18)
Route `/trust/setup`, page `src/features/trust/pages/SetupChecklistPage.tsx` with `src/features/setup/parts/SchoolSetupCards.tsx`. The six Trust rows are the Flow 3 rows (unchanged). Added: four counts, "New school" button (Owner and Full), one card per school (name, board and city, Live or Setting up, a "Structure ready" or "Needs attention" label, "N of 10 steps done", bar, Continue and Open checklist), the empty state "No school yet. Create your first school to continue." and the footer note. A school that is only Setting up shows no second label. API and decisions: brief sections 13 and 14.
