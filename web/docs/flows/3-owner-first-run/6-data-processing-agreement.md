# 6. Data processing agreement

Flow folder: `3-owner-first-run` | Brief: `0-requirements.md` | SRS: Phase 2 | Surface: client web staff app (1440 x 900), with sidebar (setup is done inside the school app shell for the Trust level) | Role: Owner (accept); others view

## Purpose
The Trust owns its students' data and we process it for the Trust, so the law needs a written contract between the two. The Owner reads and accepts it online.

## Entry and exit
- Comes from: 1 Checklist
- Goes to: 1 Checklist (row done)

## Fields and content
- Short plain-language summary card (what we do with data, what we never do, where it is kept, how to ask for export or erasure)
- Full text in a scroll area with version and date
- Checkbox "I have read this agreement on behalf of {Trust name}"; button "Accept agreement" (disabled until ticked)
- After acceptance: accepted by, on, version, download PDF

## Rules and validation
- Only the Owner can accept; the version, who, time and method are stored
- New version later asks the Owner again and shows a banner

## States to draw
Default, ticked, accepted, read-only role (no accept button), new version available.

## Exact copy
- Wording is supplied by the legal adviser; the screen uses a placeholder text block until then.
- Success: "Agreement accepted."

## Components
App shell, page header, card, checkbox, button, alert, key-value row.

## Research notes
DPDP Act section 8(2) processor contract (secondary); flow 2 decision: platform supplies it, legal adviser writes the wording.
