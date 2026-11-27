# B5. Attendance rules and freeze

Flow folder: `13-attendance-leave-proxy` | Brief: `0-requirements-student-attendance.md` (sections 3.1, 3.2, 4 R10, R11, R18 to R20, 11 screen 5) | Part: **13b** | Surface: responsive web.

Role: Principal and Administrative Officer edit the rules; Vice Principal and Coordinator read; the freeze is the Principal only. Others read through the Daily attendance screen only. Route `/schools/:schoolId/attendance/rules`.

## Purpose
Set when the register closes, how late changes are handled, and the percentage limits; lock old dates when board shortage cases are sent.

## Fields and content (13b rules only; the rest arrive with the parts that use them)
School defaults:
| Field | Format and limits | Default |
|---|---|---|
| Cut-off time | `HH:MM`, after the school start time and before the end time | 10:30 |
| Changes after the day need the Principal's approval | switch | On |
| Direct edit days (when the switch is Off) | whole days 1 to 30 | 3 |
| Minimum attendance percent | whole number 1 to 100 | 75 |
| Warn when within this percent | from the minimum up to 100 | 80 |
| Show the state only after this many marked days | 5 to 60 | 20 |
Overrides: a table of the three class groups **Pre-primary** (Nursery to Sr KG), **Primary** (Classes 1 to 5), **Middle and Secondary** (Classes 6 to 12), each with its own cut-off (blank = school default). The mode (daily or period-wise) of each group is set in the Attendance mode section (screen f1).
- Plain-language preview: "The register of Primary closes for free edits at 10:30. A change after that is saved with a note. From the next day the Principal approves changes. A child below 75 percent is Below, up to 80 percent is Watch."
- **Freeze** card (Principal): current freeze ("Locked up to 12 Oct 2026 for all classes. Reason: ...") with Clear, and a form: classes (All or one class), up to date (not in the future), reason (5 to 200). Saving needs the Principal.

## Rules and validation
- School start and end times come from Flow 4. Cut-off before the start or after the end: "The cut-off must be between the school start and end time." Warn percent below the minimum: "Warn level must be the minimum or more."
- Changing a rule never rewrites old registers; windows are computed on every write. Every change writes an audit event.
- A freeze refuses every change, correction and first register dated on or before the date (`ATTENDANCE_FROZEN`).

## States to build
Loading, error with Retry, read-only with the reason ("Only the Principal and the Administrative Officer change attendance rules."), validation per field, Save disabled until changed, saved toast, freeze set, freeze cleared, 375 / 768 / 1440 / 1920, Dark.

## Locked fields
Everything for read-only roles; the freeze form for everyone but the Principal ("Only the Principal can freeze attendance.").

## Exact copy
- Attendance rules · Save rules · Freeze attendance · Clear freeze
- Changes after the day need the Principal's approval
- The cut-off must be between the school start and end time.
