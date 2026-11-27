# 3. Edit Trust profile (drawer)

Flow folder: `3-owner-first-run` | Brief: `0-requirements.md` | SRS: Phase 2 | Surface: client web staff app (1440 x 900), with sidebar (setup is done inside the school app shell for the Trust level) | Role: Owner, Full access

## Purpose
Edit the legal identity and settings in a side drawer (decision Q5). Every field has a one-line "Why we ask".

## Entry and exit
- Comes from: 2 Trust profile "Edit profile", or an "Add" link
- Goes to: 2 Trust profile after Save

## Fields and content
Sections in the drawer:
- Identity: Trust legal name (prefilled), Registered as, Registration no., Registration date, PAN (prefilled), 12AB no., 80G no.
- GST: "Is your Trust registered for GST?" Yes/No; GSTIN only on Yes
- Address: Registered address, City, District, PIN code, State
- Contact: Official email, Phone, Website
- Settings: Default language, Time zone (default India Standard Time), Logo (PNG or JPG, 2 MB)
- Locked (Disabled state, with reason): Financial year "April to March" (Locked once money records exist. Contact support to change it.)
- Buttons: Cancel, Save profile

## Rules and validation
- PAN stored upper case; format 5 letters, 4 digits, 1 letter
- PIN 6 digits; GSTIN 15 characters, warns if characters 3 to 12 differ from the PAN
- Changing "Registered as" shows a note that the document list changes; no document is deleted
- Financial year is a Disabled field; the plan and account created date are not in this drawer (read only on screen 2)

## States to draw
Default, filled, errors (PAN, PIN, name, registration no.; static), saving, saved toast.

## Exact copy
- Errors: "Enter the Trust name", "Enter the registration number", "PAN must be 5 letters, 4 digits, 1 letter", "PIN code must be 6 digits", "Enter a 15 character GSTIN"
- Toast: "Trust profile saved"
- Type change note: "Your document list will change. Documents you already uploaded are kept."

## Components
Side panel, form section, text field, select, radio, button, alert, helper text.

## Research notes
SRS US-02-03, US-02-04; CGST Rule 46 for GSTIN (secondary); TAN not asked here (brief Q3).
