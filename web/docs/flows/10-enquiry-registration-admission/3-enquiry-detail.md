# 3. Enquiry detail

Flow folder: `10-enquiry-registration-admission` | Brief: `0-requirements.md` | SRS: Phases 14 | Surface: client web staff app (1440 x 900), with sidebar (School level)

Role: Admission Counsellor, Administrative Officer, Principal

## Purpose
Know the whole story of one enquiry and move it forward.

## Entry and exit
- Comes from: 1, 6
- Goes to: 4 Book visit, 7 Registration form

## Fields and content
- Header: child, class wanted, stage badge, owner, number ENQ/YY/NNNN
- Left: details card (child, parent, mobile, source, channel, created)
- Right: follow-up log (date, by, note, stage change), form: note, Move to stage, next follow-up, button Save follow-up
- Buttons: Book visit, Register this child, Mark lost (reason)

## Rules and validation
- Save without next follow-up: "Set the next follow-up" unless stage is Lost
- Lost needs a reason
- Registered cannot be picked by hand
- Register this child hidden when already registered

## States to draw
Default, Lost, Registered (read only), Visit scheduled.

## Locked fields
- Stage Registered: Disabled option with reason "Set by registration"

## Exact copy
- Follow-up saved
- Set the next follow-up
- Pick a reason for losing this enquiry
- Register this child

## Components
Page header, card, list item, select, date field, textarea, badge, button.

## Research notes
Brief sections 3 to 9; SRS Phases 14 and 15.

## Built (2026-10-18)
Route `/schools/:schoolId/admissions/enquiries/:enquiryId`. Left: Details card and Campus visits (each booked visit has Mark visited, No show, Cancel visit); right: Add a follow-up (note required, Move to stage, next follow-up date) and the Follow-up log. Move to stage lists New, Contacted, Visit scheduled, Visited, and Registered as a disabled option with the reason "Set by registration". Header buttons: Mark lost, Book visit, Send registration link (WhatsApp and SMS to the parent with the online registration link, logged in the follow-up log; disabled with the reason for roles that cannot register), Register this child (goes to the desk registration form with the enquiry filled in; disabled with the reason for roles that cannot register). Lost and Registered are read only; Lost is final (QC2). Mark lost needs a reason; the reason Other needs a note.
