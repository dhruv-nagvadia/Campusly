# 16. Admission settings

Flow folder: `10-enquiry-registration-admission` | Brief: `0-requirements.md` | SRS: Phases 14, 15 | Surface: client web staff app (1440 x 900), with sidebar (School level)

Role: Administrative Officer, Principal

## Purpose
Set the season rules once so everyone follows the same rules.

## Entry and exit
- Comes from: sidebar Admissions, Setup checklist
- Goes to: nothing

## Fields and content
- Season: year admitting for, Admissions open switch
- Age rules: cut-off date, minimum age per entry class
- Fees and offers: registration fee, offer validity days
- Admission steps: class from which interaction is allowed, RTE entry class, RTE percent, management quota limit
- Documents per class: checklist with mandatory flag
- Registration form extras: switches (category, religion, Aadhaar, ...)
- Visits: slot limit; follow-up escalation days

## Rules and validation
- Year required: "Choose the academic year you are admitting for"
- RTE percent 0 to 100, seats rounded down
- Offer validity whole number 1 to 60
- Cut-off and minimum ages come from board or state pack and can be adjusted

## States to draw
Default, Errors (static), View only (Principal view), Saved toast.

## Locked fields
- Year admitting for: Disabled while applications exist with reason

## Exact copy
- Admission settings
- Choose the academic year you are admitting for
- Settings saved

## Components
Form section, select, date field, switch, text field, table, alert, toast, button.

## Research notes
Brief sections 3 to 9; SRS Phases 14 and 15.

## Built (2026-10-18)
Route `/schools/:schoolId/admissions/settings`. Cards: Season, Age rules, Fees and offers, Admission steps, Documents per class, Registration form extras, Visits and follow-ups. One Save settings button (sticky footer) with Discard changes; errors show under each field and the cursor moves to the first. Year admitting for is disabled while applications exist, with the reason. A year with no classes shows "No classes in <year> yet.". Roles that can only view see every field disabled and a banner with the reason. Toast "Settings saved".
