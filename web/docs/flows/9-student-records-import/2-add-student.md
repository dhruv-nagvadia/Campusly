# 2. Add student

Flow folder: `9-student-records-import` | Brief: `0-requirements.md` | SRS: Phases 12, 13 | Surface: client web staff app (1440 x 900), with sidebar (School level)

Role: Administrative Officer, Principal

## Purpose
Create one student with family, class and consent in one page.

## Entry and exit
- Comes from: 1 Students list (Add student)
- Goes to: 3 Student profile after save; 11 Record consent (sheet)

## Fields and content
- Section Student: first name, middle name, surname, gender, date of birth (with words under it), blood group, mother tongue, nationality, photo
- Section Class: academic year (Current), class, division or "Assign later", medium (prefilled), date of joining, admission number (auto, or type an old number), previous school
- Section Government and welfare: category, religion, CWSN type, BPL, RTE, medical alert, Aadhaar, UDISE+ PEN, APAAR ID; each sensitive field shows "Consent needed" until consent is recorded
- Section Family: first guardian (name, relation, mobile, email, occupation, income band), primary contact; link "Add another guardian" up to 4
- Section Address: current address, permanent address with "same as current"
- Footer: Cancel, Save student

## Rules and validation
- Required: first name, surname, date of birth, gender, class, medium, guardian name, guardian mobile
- Date of birth not in the future; mobile 10 digits starting 6 to 9; Aadhaar 12 digits; PEN 11; APAAR 12
- Duplicate (same name and date of birth): warning with the student's name and admission number; second save adds
- Division full: "<division> is full (<capacity>)"
- Mobile of another family: links as sibling with message; shown before save
- Aadhaar, category, religion, APAAR cannot be saved without consent (US-12-03)

## States to draw
Default, Errors (static), Possible duplicate, Division full, Sibling found, Consent needed.

## Locked fields
- Admission number: Disabled after save with reason "Never changes"

## Exact copy
- Add student
- Required
- Cannot be in the future
- Aadhaar has 12 digits
- Possible duplicate: <name>, <admission no.>. Save again to add anyway.
- <division> is full (<capacity>)
- Linked to the existing family as a sibling
- Consent needed before saving this field
- <name> added as <admission no.>

## Components
App shell, page header, form section, text field, select, date field, phone input, file upload, switch, alert, button.

## Research notes
Brief sections 3 to 10; SRS Phases 12 and 13.

## Built (2026-10-18)
Route `/schools/:schoolId/students/new`, page `src/features/students/pages/AddStudentPage.tsx`. Five cards: Student, Class, Government and welfare, Family (1 to 4 guardians, exactly one primary, ticking Primary clears the others), Address (permanent same as current by default). The academic year is shown disabled (always the Current year). Date of birth shows the words under it. Admission number is empty by default and the next number is the placeholder. A division option shows seats left; a full division shows `<division> is full (<capacity>)` before saving. While typing the page asks `students/check`: a mobile of another family shows "Linked to the existing family as a sibling" with the children; the same name and date of birth shows the duplicate warning (one more Save adds it); an age far from the class shows a warning. When category, religion, Aadhaar or APAAR ID is filled in, a Parent consent block appears (signed form only, date, scan, wording version disabled) and the fields say "Consent needed before saving this field" until it is complete. Errors list on top, the first bad field gets focus; the footer is sticky. Read-only roles and closed years get the reason banner and a disabled form. Toast: `<name> added as <admission no.>`.
