# 7. Registration form (desk)

Flow folder: `10-enquiry-registration-admission` | Brief: `0-requirements.md` | SRS: Phases 14 | Surface: client web staff app (1440 x 900), with sidebar (School level)

Role: Admission Counsellor, Administrative Officer

## Purpose
Register a child at the desk from an enquiry and record the registration fee.

## Entry and exit
- Comes from: 3 Enquiry detail, 1 (New registration)
- Goes to: 9 Applications, 8 Registration fees

## Fields and content
- Child: first, middle, surname, gender, date of birth, class applying for, medium, previous school, TC no.
- Age check line: cut-off date, age on cut-off, result
- Parents: father, mother (name, mobile, occupation), guardian if different
- Address (current)
- Optional extras per branch (category, religion, ... from Admission settings)
- Quota: General, Management, RTE
- Fee: amount, paid by UPI / Cash / Card, reference; RTE quota hides fee
- Footer: Cancel, Register and record fee

## Rules and validation
- Required: first name, surname, date of birth, class, father or guardian name, mobile
- Below minimum age: "Age on <cut-off> is <y m>; <class> needs <n>+. Choose another class or tick age relaxation." Relaxation needs a reason and goes to the Principal
- Reference required for UPI and Card
- Duplicate open application (same first name + date of birth) blocks save
- RTE quota: no fee, no registration fee line

## States to draw
Default (prefilled from enquiry), Below minimum age, Errors (static), RTE quota, Registered (success with receipt).

## Locked fields
- Admission number: not shown (created at confirmation)

## Exact copy
- Register this child
- Age on <date> is <y> y <m> m
- Register and record fee
- Application <no.> created. Receipt sent on WhatsApp.
- An open application for <child> already exists.

## Components
Form section, text field, select, date field, phone input, switch, alert, button, badge.

## Research notes
Brief sections 3 to 9; SRS Phases 14 and 15.

## Built (2026-10-18)
Route `/schools/:schoolId/admissions/register` (`?enquiry=<id>` prefills child, class, father name and mobile, source), page `src/features/admissions/pages/RegistrationFormPage.tsx` with shared fields in `parts/RegistrationFields.tsx`. Cards: Child (age line from the server while typing, "Age on 31 Mar 2027 is 4 y 7 m"; below the minimum shows the message and a tick "Ask the Principal for age relaxation" that needs a reason of 5 characters or more), Parents (father, mother, guardian if different; at least a father or guardian with name and mobile), Address, More details (only the extras Admission settings switched on; category, religion, Aadhaar and APAAR need the consent tick), Quota and fee (General, Management, RTE; RTE is disabled with the reason unless the chosen class is the RTE entry class, and then hides the fee). Fee: amount fixed from settings, Paid by UPI, Cash or Card, reference required for UPI and Card. A duplicate (same first name and date of birth, open application) shows a red alert with a link and blocks the save. Footer Cancel and "Register and record fee" ("Register this child" when no fee is due). On save: toast "Application <no.> created. Receipt sent on WhatsApp." and the application opens. States: loading, error with retry, no year chosen, no classes in the year, already registered (link to the application), read only with the reason, role without the right, admissions closed (desk still works). Questions: QD1, QD2.
