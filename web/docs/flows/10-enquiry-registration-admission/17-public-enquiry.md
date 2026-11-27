# 17. Public enquiry form

Flow folder: `10-enquiry-registration-admission` | Brief: `0-requirements.md` | SRS: Phases 14 | Surface: parent mobile web page (390 x 844), no sidebar

Role: Parent (no sign in)

## Purpose
Let a parent send an enquiry from a phone in under a minute.

## Entry and exit
- Comes from: QR or website link
- Goes to: confirmation

## Fields and content
- School header, language (English, Gujarati, Hindi), form: child name, date of birth, class wanted, parent name, mobile, how you heard about us, consent line, button Send OTP
- OTP step, Done step with prospectus link

## Rules and validation
- OTP confirms mobile
- Only needed fields; consent required; no tracking tools
- Closed: message "Admissions are closed"

## States to draw
Form, OTP, Done, Closed, Errors (static).

## Locked fields
- None

## Exact copy
- Admission enquiry
- I agree to be contacted by the school about admission.
- Thank you. The school will call you.
- Admissions are closed.

## Components
Text field, phone input, select, checkbox, button, alert.

## Research notes
Brief sections 3 to 9; SRS Phases 14 and 15.

## Built (2026-10-18)
Route `/admission/:schoolCode` (open, no sign in; `?tag=` is kept as the source tag). One narrow column in the shared parent frame. Steps: form (mobile first, parent, child, class, source, consent), code (6 digits, resend after the wait, Change details), Done ("Thank you. The school will call you."). Closed shows only "Admissions are closed.". An unknown or inactive code shows the server message with Try again. Language is shown disabled with English only (QC5). The mobile is confirmed with a 6-digit code (5 codes an hour, 5 wrong tries then 15 minutes). A parent who sends the form twice does not create a second enquiry.
