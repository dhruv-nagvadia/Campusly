# 4. Trust documents

Flow folder: `3-owner-first-run` | Brief: `0-requirements.md` | SRS: Phase 2 | Surface: client web staff app (1440 x 900), with sidebar (setup is done inside the school app shell for the Trust level) | Role: Owner, Full access (upload); Approver and View only (open)

## Purpose
One place for the legal documents with their review status. The list depends on "Registered as" (brief section 5).

## Entry and exit
- Comes from: 1 Checklist; sidebar "Documents"
- Goes to: 5 Upload document (drawer)

## Fields and content
- Table: Document, File, Uploaded on, Needed for (Profile / Payment checks), Status, action
- Status badges: Missing, Uploaded, In review, Verified, Needs a new file (with reason under the badge)
- Groups: "Required for every Trust", then "For a {type}", then "Only if it applies"
- Summary "x of N required documents uploaded" with progress bar
- Row actions: Upload or Replace, Open, History

## Rules and validation
- PDF, JPG or PNG, up to 5 MB
- Documents that no longer apply after a type change show "Not needed" and stay
- Replace keeps the old file in History
- View only can open but not upload

## States to draw
Default (all missing), partly uploaded, in review and verified mix, needs a new file, type changed (Not needed rows), read-only role.

## Exact copy
- Subtitle: "Kept once for the Trust. Reused for payment checks and audits."
- Needs a new file reason example: "The page with the registration number is cut off."

## Components
App shell, page header, table (header cell, row, cell), badge, button, progress bar, empty state, tabs.

## Research notes
Brief section 5 (Razorpay and PayU checklists), Q2, Q6 (statuses). Review is admin side (`_platform-console-later/admin-work-for-client-flows.md`).
