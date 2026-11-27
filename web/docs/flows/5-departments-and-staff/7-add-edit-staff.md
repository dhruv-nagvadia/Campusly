# 7. Add or edit staff

Flow folder: `5-departments-and-staff` | Brief: `0-requirements.md` | SRS: Phase 6 | Surface: client web staff app (1440 x 900), with sidebar

## Purpose
Add one person with personal, job, identity and app access details.

## Entry and exit
- Comes from: 6 (Add staff), 8 (Edit)
- Goes to: 8 on Save, invite sent if chosen

## Fields and content
- Personal: Full name, Mobile (Shared number tick), Email, Gender, Date of birth, Photo, Address
- Job: Department, Second department, Designation, Employment type, Joining date, Employee code (auto), Qualifications, Subjects this person can teach, Weekly period limit
- Identity (optional): PAN, Aadhaar last 4 digits, consent tick
- App access: Send invite now or No app access, role from designation

## Rules and validation
- Mobile unique: Already used by <name>; offer Add to this school if the person exists elsewhere in the Trust
- Age 18 or more on joining; code never reused
- Consent tick required when PAN or Aadhaar is filled
- Designation list follows the department
- Principal or Leadership role cannot be given here

## States to draw
Add (empty), Edit, errors (mobile used, PAN format), existing person in another school.

## Locked fields
- Employee code Disabled in edit with reason: Codes are never changed
- Role Disabled when designation is Principal

## Exact copy
- I have the staff member consent to keep these details
- Enter the last 4 digits

## Components
Side panel (Lg), scrim, text field, phone input, date field, select, checkbox, radio, file upload, alert, button.

## Research notes
Brief sections 4 to 9; SRS US-05/US-06 as listed in the brief.
