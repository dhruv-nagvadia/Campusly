# C5. Absent alerts

Flow folder: `13-attendance-leave-proxy` | Brief: `0-requirements-student-attendance.md` (sections 3.9, 4 R32 and R33, 7, 11 screen 13) | Part: **13c** | Surface: responsive web (list, cards on a phone).

Role: Administrative Officer, Principal, Coordinator, Vice Principal, Section Head (scope). Others do not see the page.

Route: `/schools/:schoolId/attendance/alerts?date=` (menu: Daily "Absent alerts").

## Purpose
See which parents were told, which messages failed, and send the waiting ones now.

## Fields and content
- Date picker (today first), tiles **Sent**, **Waiting**, **Not delivered**, **Cancelled** (a child corrected before the time).
- **Runs**: time, who (System or the person who pressed Send now), counts by channel (WhatsApp, SMS), not delivered.
- **Alerts** table: student, division, guardian, mobile (masked), channel, status, time.
- **Not delivered** list with the guardian to call (no valid mobile or not receiving messages).
- Button **Send now** (Administrative Officer, Principal): releases every alert that is due. With nothing due: "Nothing is waiting to be sent."

## Rules
- Only an Absent status makes an alert, never Leave, Late or Half day (R32). Due at the school's alert time (default 10:45); a register saved after it is due at once. The mock has no clock: alerts are released by the first read after the due time and by Send now (R40); the outbox keeps a sample of five messages per run, the alert table keeps every message.
- Guardians: all who receive messages (de-duplicated by mobile) or the primary guardian only, per the rule. Channel: WhatsApp when the guardian has a mobile, else the alert is Not delivered.
- A child corrected to Present, Late, Half day or Leave before the time is Cancelled; after the alert was sent a **correction message** goes (R33).

## States to build
Loading, empty ("No absent alerts for this date."), error with Retry, no access, sending, 375 / 768 / 1440 / 1920, Dark.

## Locked fields
All read only except the date and Send now.

## Exact copy
- Absent alerts · Send now · Not delivered · Cancelled
- Nothing is waiting to be sent.
- No absent alerts for this date.
