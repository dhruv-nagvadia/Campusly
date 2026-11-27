# 2. Apply for leave (drawer)

Flow folder: `13-attendance-leave-proxy` | Brief: sections 3e, 4B (R7, R10 to R17, R21 to R24), 4C (R25 to R28, R35) | Part: **13a** | Surface: drawer over screen 1 (full screen on a phone).

Role: the staff member (for themselves). HR Executive, Principal and Administrative Officer can **apply on behalf** of a staff member (field **For** visible to them).

## Purpose
Ask for leave with the days and the balance shown before sending, and see who will decide.

## Entry and exit
- Comes from: 1 My leave (Apply for leave), 8 Leave balances (apply on behalf).
- Goes to: back to 1 with a toast "Leave applied. LV/26/0042 goes to Anjali Mehta, then Kiran Desai."

## Fields and content
| Field | Format and limits | Required | Message |
|---|---|---|---|
| For | a staff member (on behalf only); default me | Yes on behalf | |
| Reason for applying on behalf | 10 to 200 characters (on behalf only) | Yes | "Write at least 10 characters." |
| Leave type | one of the active types; not eligible ones disabled with the reason | Yes | "Choose a leave type" |
| From | date | Yes | "Check the dates" |
| To | date, not before From; defaults to From | Yes | "Check the dates" |
| Half day | None, First half, Second half (only when From equals To and the type allows) | No | |
| Reason | 5 to 300 characters | Yes | "Write a reason" |
| Expected delivery date, children already living (0 to 10) | Maternity only | Maternity | "Enter the expected delivery date" |
| Birth proof, certificate | up to 3 files, PDF, JPG or PNG, 5 MB each (file name only in the demo) | by type (R16, R19) | "Add the medical certificate" |
| Add it within 3 days of returning | Sick only, when a certificate is needed | No | |
| Contact during leave | 10-digit mobile | No | |

- **Preview** (updates after every change, from `POST /leave/check`): days per date ("Thu 22 Oct 1, Fri 23 Oct 1, Sat 24 Oct 1 = 3 days", holidays and weekly offs shown as "Not counted"), **Balance** ("CL: 9 left, this takes 3, 6 left"), **Goes to** ("Anjali Mehta, then Kiran Desai"; "A Trustee decides a Principal's leave"), **Also off on these dates** (names of the department only), for a teacher **N periods to cover** (a count from the published timetable; "Timetable not published" when none).
- **Split suggestion** when the balance is short: "Only 2 CL left. Choose leave without pay for the rest." with the button **Split: 2 CL and 1 without pay** that fills the parts.
- Buttons **Send for approval**, **Cancel**.

## Rules and validation
- Server rules in the brief: R10 counting (weekly off and holidays not charged; Saturday 1 day or 0.5 by the school setting; sandwich off by default), R12 half day, R13 overlap, R14 balance (nothing is saved while short), R15 past dates (cannot start in the past; Sick may go back up to 3 days; until Flow 13d exists only the date window is checked), R16 document, R17 longest at a time and notice, R22 maternity days (182 or 84, latest From = expected delivery minus 56 or 42 days), R23 notice period and Left staff, R7 eligibility.
- Error codes shown on the field or as a banner: DATES_INVALID, PAST_DATE, ALL_HOLIDAYS ("Those dates are holidays."), OVERLAP ("You already have leave on these dates."), BALANCE_SHORT, NOT_ELIGIBLE, DOCUMENT_REQUIRED, NOTICE_SHORT ("Apply at least 7 days before."), TOO_LONG ("No more than 3 days at a time for this leave."), AFTER_LAST_DAY, YEAR_CLOSED, NO_APPROVER ("No Trustee can approve this. Ask the Owner to add an Approver.").
- Sending the same dates again while the first is Pending is refused by OVERLAP.

## States to build
Loading preview, preview error, validation, submitting, success toast, conflict (balance changed: "The balance changed. Check the days again."), 375/768/1440/1920, Dark.

## Locked fields
Types the person cannot use are disabled with the reason. On behalf: "For" is chosen once; the staff member is told and can cancel.

## Exact copy
- Leave type
- Half day
- Send for approval
- Goes to
- Also off on these dates
- Leave cannot start in the past
- You already have leave on these dates.
- Split: 2 CL and 1 without pay
