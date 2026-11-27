# 13. Confirm admission

Flow folder: `10-enquiry-registration-admission` | Brief: `0-requirements.md` | SRS: Phases 15 | Surface: client web staff app (1440 x 900), with sidebar (School level)

Role: Administrative Officer

## Purpose
Create student, family, enrolment and admission number in one step.

## Entry and exit
- Comes from: 10 (Offer sent)
- Goes to: Flow 9 Student profile

## Fields and content
- Modal: fee received (mode, reference, date), division (free capacity shown), admission number preview (next number), family result (new family or linked to <name> by mobile), documents copied count
- Footer: Cancel, Confirm admission

## Rules and validation
- Division full cannot be chosen
- Reference required for UPI, Card, Cheque and Bank transfer
- All records are created or none (all-or-nothing)
- Existing guardian mobile links to the family

## States to draw
Default, Division full, Linked to existing family, Error (nothing created, static), Done.

## Locked fields
- Admission number: Disabled preview with reason "Created on confirmation"

## Exact copy
- Confirm admission
- <name> admitted to <class>-<division>. Admission no. <no.>.
- Linked to existing family <name>.
- Nothing was created. Try again.

## Components
Modal (Form), select, date field, text field, alert, button.

## Research notes
Brief sections 3 to 9; SRS Phases 14 and 15.

## Built (2026-10-18)
Dialog on the detail page of an application in Offer sent (`parts/ConfirmAdmissionModal.tsx`; Administrative Officer or Principal). Shows: the fee received (mode, reference, date) when the fee was not paid online and the child is not RTE, otherwise a green line with the payment or "No admission fee is due for this child."; Division (the free capacity is shown, full divisions are disabled and give "<division> is full (<capacity>)"); Admission number as a disabled field with "Created on confirmation"; the family result ("A new family will be created." or "Linked to existing family <name>."); the number of verified papers to copy. Footer Cancel and Confirm admission. Done state: "<name> admitted to <class>-<division>. Admission no. <no.>." with a link to the student profile and, when linked, "Linked to existing family <name>.". A failure shows "Nothing was created. Try again." with the reason; nothing is saved (all or nothing). The student is created in the admitting year (an Upcoming year shows under Students with a "Joins <year>" badge and a Year choice). Questions: QD9.
