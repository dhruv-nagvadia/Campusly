# 5. Upload document (drawer)

Flow folder: `3-owner-first-run` | Brief: `0-requirements.md` | SRS: Phase 2 | Surface: client web staff app (1440 x 900), with sidebar (setup is done inside the school app shell for the Trust level) | Role: Owner, Full access

## Purpose
Upload or replace one document. The Owner must tick a consent line before upload (Q9).

## Entry and exit
- Comes from: 4 Trust documents
- Goes to: 4 Trust documents with the row set to In review

## Fields and content
- Document name (read only) and what it is for ("Needed for: Profile and payment checks")
- File chooser: "Choose a PDF, JPG or PNG up to 5 MB"
- Required checkbox: "Our verification team can open this file to check it. Every view is logged."
- Buttons: Cancel, Upload (disabled until a file is chosen and the box is ticked)

## Rules and validation
- Type and size checked before upload; virus scan after
- Replacing keeps the old version

## States to draw
Default, file chosen with box unticked (Upload disabled), ready, uploading with progress, error wrong type or too large (static), network error (static).

## Exact copy
- Errors: "This file type is not allowed. Choose a PDF, JPG or PNG." "This file is larger than 5 MB."
- Toast: "{Document} uploaded. It is now in review."

## Components
Side panel, File upload (library C13), checkbox, button, alert, progress bar.

## Research notes
Brief Q9 (consent), section 5 rules. File upload exists in the library (C13). A consent checkbox row sits above the Upload button.
