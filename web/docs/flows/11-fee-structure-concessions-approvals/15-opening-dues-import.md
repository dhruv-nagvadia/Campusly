# 15. Opening dues import

Flow folder: `11-fee-structure-concessions-approvals` | Brief: `0-requirements.md` | SRS: Phase 17 (US-17-15, FL-17-06) | Surface: client web staff app (1440 x 900), with sidebar. Route: `/schools/:schoolId/fees/opening-dues` (new menu item "Opening dues" in the Fees group).

Role: Accountant (imports), Principal (approves a reversal)

## Purpose
Bring the unpaid fees of the old software into the system so they are not lost, and collect them before current fees.

## Entry and exit
- Comes from: sidebar Fees, setup
- Goes to: students' fee plans (screen 19)

## Fields and content
- Three steps: **Upload**, **Preview**, **Result**; and a list **Imports** with file, date, user, rows, total, status (Imported, Reversed) and **Request reversal**.
- Upload: **Download template** (admission number, amount, year the dues belong to, remarks), file field (.xlsx or .csv, up to 5,000 rows).
- Preview: counts of valid and error rows and the total; table of rows with the reason for an error ("Student not found", "Amount must be a number and not zero", "Duplicate row"); a row for a student who already has opening dues is flagged and skipped unless **Replace** is chosen (only when nothing is paid against it). Buttons **Continue with valid rows only**, **Upload again**.
- Result: count and total imported, file name, batch id; the items appear in each student's plan as "Previous year".

## Rules and validation
- Admission numbers are matched in this school (slashes, dashes and case ignored, as in the photo import). Amount: a number, not zero; a negative amount is an **opening advance**, adjusted against the first dues.
- Each student gets one item "Opening balance <year>" under the system head, due on the first day of the current year; the source file name, date and user are kept.
- Opening dues are collected before current fees (Flow 12).
- A reversal request (action type "opening dues reversal", approver Principal) removes only opening items with nothing paid against them; paid items stay and are listed for manual correction. Nothing changes until it is approved.
- The import is refused when there is no Current year ("Create the current academic year first.").
- Writes `logEvent` for the import and the reversal.

## States to build
Upload empty, File error (wrong type, over 5,000 rows, missing columns), Preview with errors, Preview clean, Importing, Result, Imports list empty, Reversal dialog, Reversal pending, Reversed, Loading, Error, Phone layout.

## Locked fields
- Import: only the Accountant; Request reversal: only the Accountant; others read the history.

## Exact copy
- Opening dues
- Download template
- Student not found
- Continue with valid rows only
- Request reversal
- Previous year

## Components
Wizard-style steps, file field, table with row states, alert, button, modal, badge, empty state.

## Research notes
Brief section 3; SRS US-17-15, FL-17-06, BR-17-10; the Flow 9 import reader is reused (`importFile.ts` pattern); open point on one total per student (default).
