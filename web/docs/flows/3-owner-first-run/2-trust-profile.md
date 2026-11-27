# 2. Trust profile (view)

Flow folder: `3-owner-first-run` | Brief: `0-requirements.md` | SRS: Phase 2 | Surface: client web staff app (1440 x 900), with sidebar (setup is done inside the school app shell for the Trust level) | Role: Owner, Full access, Approver, View only

## Purpose
Read view of the Trust's legal identity and settings, as in the demo artifact (two cards). Missing required values show an "Add" link so the profile can be finished from here.

## Entry and exit
- Comes from: 1 Checklist; sidebar "Trust"
- Goes to: 3 Edit Trust profile (drawer)

## Fields and content
- Card "Legal entity": Name, Registered as, Registration no., Registration date, PAN, 12AB, 80G, GST registration (GSTIN or "Not registered")
- Card "Address and settings": Registered address, State, Official email, Phone, Website, Financial year, Default language, Time zone, Plan, Account created
- Logo at the top of the page header
- Button "Edit profile" (Owner, Full access)
- Each card header shows a completeness note, for example "2 details missing"

## Rules and validation
- Plan and account created are read only (changed in billing)
- Financial year shows a lock once money records exist: "Contact support to change this."
- Dash shown for empty optional values

## States to draw
Default, profile incomplete (Add links and a warning alert), read-only role (banner, no button), trial banner.

## Exact copy
- Page subtitle: "Legal details used on receipts, certificates and government filings."
- View-only banner: "You have view-only access. You cannot change anything here."

## Components
App shell, page header, card, key-value row, badge, button, alert.

## Research notes
Artifact Trust profile, SRS US-02-03, US-02-04. Field list from brief section 4.
