# 2. Add enquiry

Flow folder: `10-enquiry-registration-admission` | Brief: `0-requirements.md` | SRS: Phases 14 | Surface: client web staff app (1440 x 900), with sidebar (School level)

Role: Receptionist, Admission Counsellor, Administrative Officer

## Purpose
Add an enquiry in under one minute.

## Entry and exit
- Comes from: 1 Enquiries board
- Goes to: 3 Enquiry detail

## Fields and content
- Side panel fields: child first name, surname, gender, date of birth, class wanted, parent name, mobile, channel, source, referred by (Parent referral only), note, next follow-up (default tomorrow), owner (me)
- Footer: Cancel, Save enquiry

## Rules and validation
- First name, surname, parent name, mobile required
- Mobile 10 digits starting 6 to 9
- Duplicate open enquiry (same first name + mobile): "An open enquiry for <child> already exists" with link
- Next follow-up cannot be in the past

## States to draw
Default, Errors (static), Duplicate found.

## Locked fields
- Owner: Disabled for Receptionist (set to self) with reason

## Exact copy
- Add enquiry
- Required
- An open enquiry for <child> already exists.
- Enquiry added. Prospectus link sent to the parent on WhatsApp.

## Components
Side panel, text field, select, date field, phone input, textarea, alert, button.

## Research notes
Brief sections 3 to 9; SRS Phases 14 and 15.

## Built (2026-10-18)
Side panel (Drawer, large) in the board page. Sections Child, Parent, How they came, Follow-up. Channel offers Walk-in and Phone only (QR and Website come from the public link). Source list is the school's source list; Referred by appears for Parent referral and is required (QC7). Next follow-up defaults to tomorrow and cannot be before today. Owner: a Receptionist sees their own name, disabled, with the reason; Counsellor, Administrative Officer and Principal can choose. A duplicate open enquiry (same first name and mobile) shows a warning with a link to the existing enquiry; Lost enquiries do not count (QC2). When the school has no classes in the admitting year the panel says so and the class stays optional.
