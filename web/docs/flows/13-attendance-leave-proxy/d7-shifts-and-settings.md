# D7. Shifts, late rules and attendance settings

Flow folder: `13-attendance-leave-proxy` | Brief: `0-requirements-staff-leave-proxy.md` (sections 3h, 4D R40 to R43, 11 screen 14) | Part: **13d** | Surface: responsive web (cards, drawer; full screen on a phone).

Role: HR Executive (adds and edits shifts, changes settings), Administrative Officer (changes settings, reads shifts). Principal, Vice Principal and Trustee read only. Other roles do not see the page (403: "You do not have access to staff attendance.").

Route: `/schools/:schoolId/staff-attendance/shifts` (second tab of the staff attendance row: Today, Shifts and settings, Devices and import, Months).

## Purpose
Say when each group of staff reports, when they are late, when a day counts as half a day, what a run of late marks costs, and where the campus is so the phone punch can be checked.

## Data shown (`GET /staff-attendance/shifts`)
1. **Notes at the top**
   - When `staffWithoutShift` is above 0: warning "N staff have no shift. Their days show No shift until a shift covers them." (1: "1 staff member has no shift. ...").
   - Role line when the person cannot change something (see Access).
2. **Shifts** (card per shift, A to Z; **Add shift** in the page header). A line "Starter values. Confirm with your school." sits under the heading.
   - Name, **Applies to** (`appliesText`: "Teaching staff", "Non-teaching staff", "3 named people"; named people are listed by name), badge **Starts 20 Oct 2026** when the effective date is in the future.
   - Reports at, Ends at, Grace (minutes), Absence cut-off, Half day if the first punch is after, Half day if the last punch is before, Late rule (`lateRuleText`), Effective from (`14 Aug 2026`), People covered today.
   - Button **Edit** (opens the drawer).
   - Empty (no shift at all): "No shifts yet. Add a shift so staff days get a status." with Add shift.
3. **Attendance settings** (one card, one Save).

## Shift drawer (Add shift, Edit shift)
| Field | Rule and exact message |
|---|---|
| Shift name | required, 2 to 40 characters, unique in the school. "Use 2 to 40 characters." / "A shift with this name already exists." (server) |
| Applies to | Teaching staff, Non-teaching staff, or Named people (a search box and a checkbox list of staff; the list scrolls; "N selected"). "Choose a category or name the staff." |
| Reporting time | `HH:mm`. "Use a time like 09:30." / "Reporting time must be before the end time." |
| End time | `HH:mm` |
| Grace (minutes) | whole number 0 to 60, default 10. "Use 0 to 60 minutes." A punch up to reporting time plus grace is Present. |
| Absence cut-off | `HH:mm`, after the reporting time. "The absence cut-off must be after the reporting time." |
| Half day if first punch after | `HH:mm`, after the reporting time. "Must be after the reporting time." |
| Half day if last punch before | `HH:mm`, before the end time. "Must be before the end time." |
| Late marks in a month | whole number 1 to 31, default 3. "Use 1 to 31." |
| What happens | Count only, Half day of casual leave, Half day of salary. "Choose what happens." |
| Effective from | date, required ("Pick a date"). New shift: today. |

- **Live validation**: each box is checked when the person leaves it and on every change after that; Save checks all and moves the keyboard to the first box with a message. A sentence under the late rule reads back the choice ("3 late marks in a month: half day of casual leave is deducted.").
- **Effective from** says: "The new times apply from this date. Days before it keep their old times and are never recalculated."
- Edit: the date starts as today. If only the name changes, the shift keeps its own start date. If a rule changed (times, grace, late rule, who it applies to) the date must be after the date the shift started ("Choose a date after 1 Jun 2026. Earlier days keep their old times."), because a change from that date is saved as a new row and the older row keeps its days (R43). A shift that starts today or later can be changed from its own date.
- Buttons: **Cancel**, **Save shift** (loading while saving). Success toast: "Shift saved". Server field messages (`fields`) are shown under the matching boxes; anything else shows as a danger alert above the form.

## Settings card (`PUT /staff-attendance/settings`)
| Field | Rule and exact message |
|---|---|
| Campus latitude | decimal, -90 to 90. "Latitude is between -90 and 90." Hint: "The campus point. A punch from the app is checked against it." |
| Campus longitude | decimal, -180 to 180. "Longitude is between -180 and 180." |
| Radius (metres) | whole number 50 to 500, default 150. "Use 50 to 500 metres." |
| App punch for Teaching staff | switch |
| App punch for Non-teaching staff | switch (when off, that group is marked from the school device only) |
| Punch out required | switch (when on, a day with In and no Out is flagged Out missing) |
| Missed punches allowed per month | whole number 0 to 10. "Use 0 to 10." |
| Days to send a missed punch | whole number 1 to 30. "Use 1 to 30 days." |
| Daily summary time | `HH:mm`. "Use a time like 07:50." |
| Month cut-off day | whole number 1 to 28. "Use 1 to 28." Hint: "A month closes by itself on this day of the next month unless HR keeps it open." |

- When `settings.saved` is false: warning "These are the starter values. Save to confirm them."
- Buttons: **Save settings**, **Discard changes**; "You have changes that are not saved." Leaving the page with changes asks "Leave without saving?". Success toast: "Settings saved".
- Selfie with punch is not offered (Q9).

## States to build
Loading skeleton, error with **Try again**, no access, empty (no shifts), default, drawer: empty, validation, submitting, server error; settings: validation, saving, saved, read only. 375 / 768 / 1440 / 1920, Dark.

## Locked fields and role differences (disabled with a reason, never silently hidden)
- Settings boxes, switches and Save are disabled unless `can.settings`: "Only the HR Executive and the Administrative Officer can change this."
- Add shift and Edit are disabled unless `can.manage`: "Only the HR Executive can add or change shifts." The reason is written under the page header, not only in a tooltip.
- The Trustee sees everything read only with the same lines.

## Responsive
- 375: one column, cards full width, the drawer fills the screen, buttons stack full width, touch targets 44 px.
- 768: shift cards in two columns, settings boxes in two columns.
- 1440 and 1920: shift cards in two columns inside the content width (capped at 1200 and centred); settings boxes in three columns.
- No horizontal page scroll; long shift names and staff names wrap.

## Accessibility
Every box has a visible label and helper or error text tied by `aria-describedby`; the drawer and dialogs trap focus and close with Esc; the tab row is a `nav` with the current page marked; the staff list in the drawer is a group with a label; badges carry text, never colour alone.

## What it creates for later screens
Shift rows (with effective dates) used by Today and My attendance for the status of every working day (R40, R41, R43); the late rule used by the late-mark count and the Late-rule deduction (R42); the campus point and radius used by the app punch (R37); the missed punch limit and window (R46); the cut-off day used by Months (R45); the summary time used by the daily message to HR. Every save writes an audit event.
