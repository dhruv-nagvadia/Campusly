# 24. Enrol, Stop and Change option

Flow folder: `11-fee-structure-concessions-approvals` | Brief: `0-requirements.md` (sections 3, 4, 9, Q10) | SRS: Phase 18 (US-18-03 to 08, BR-18-01 to 03) | Surface: client web staff app, **three modals** over screen 22 and over the Services card of screen 19. Part of **Flow 11b**.

Role: Accountant, Administrative Officer (any service), Department head (their own department's services). Principal and trustees read only.

## Purpose
Put a child on a service from a month, move them to another option, or stop the service, with the bills following the whole months used.

## Entry and exit
- Comes from: 22 (Enrol a student, row buttons), 19 (Services card)
- Goes to: back to the page with a toast; the child's Fees tab shows the new dues at once

## Fields and content
**Enrol a student**
- **Service** (select of offered services; fixed when opened from a service card).
- **Student** (search by name or admission number, active students of the school; shows class and division).
- **Option** (select, shows the fee: "Zone A, Rs 1,200 per month").
- **From month** (select of months from the current month to the last month of the year).
- Preview line: "Billed from <Mon YYYY>: <n> months, Rs <total> this year." and the new instalment amounts when a structure exists. A one-time service shows "Billed once: Rs <fee> in <instalment>".
- Buttons **Cancel**, **Enrol**. Toast "<Student> is enrolled in <Service>".

**Change option**
- Shows current option and from month. **New option** (select), **From month** (current month or later). Preview of the difference. Button **Change option**. Toast "Option changed".

**Stop service**
- **Last month billed** (select from the current month to the year end; default the current month), **Reason** (required, 10 or more characters). Text "No fee is billed after <Mon YYYY>. Unpaid dues for later months are removed." Button **Stop service** (danger). Toast "Service stopped".

## Rules and validation
- A child needs an **Active** enrolment in the current or upcoming year of this school; the service must be **Offered**; a child is enrolled in a service once at a time ("<Student> is already enrolled in <Service>.").
- Whole months only (BR-18-02): the month counts in full. From month is not before the current month (no back billing) and not after the year end. The earliest last month is the **current month** (no notice period).
- Bills: a monthly service is billed for the months of each instalment of the child's fee structure inside the enrolment (a quarterly plan joined in November bills 2 months in Q3 or Q4 as the dates fall); with no approved structure it is billed month by month on the 10th. The due date is never earlier than the 10th of the from month. A one-time service creates one item in the instalment that holds the from month.
- **Change option:** the old row ends the month before, a new row starts (history keeps both). Changing in the same month the old row started replaces the option in place.
- **Stop:** unpaid items after the last month are removed or lowered; a paid amount above the new figure becomes credit (shown on the fee plan). Paid amounts and receipts never change.
- A **boarding** service moves the child to the Boarder amounts of the structure while Active, and back when stopped; unpaid structure items recalculate.
- A department head acts only on their own department's services. Others see the buttons disabled with "Only the department head or the office can do this."
- Closed year: disabled with "This academic year is closed."
- Every action writes a log event and a message to the department head (outbox only).

## States to build
Enrol default, Preview, Student already enrolled, Service not offered, Year closed, Field errors, Saving; Change default, Same-month swap; Stop default, Reason too short, Credit created note; Loading, Error.

## Locked fields
- Service when opened from a card. Student when opened from the child's Fees tab.

## Exact copy
- Enrol a student
- Change option
- Stop service
- Last month billed
- Reason (stop)
- <Student> is enrolled in <Service>
- Option changed
- Service stopped
- <Student> is already enrolled in <Service>.
- Write at least 10 characters.

## Components
Modal, select, search select, text area, preview line, button, alert, `useToast`.

## Research notes
Brief sections 3, 4, 9, Q10 and 11; SRS US-18-03 to US-18-08, BR-18-01 to BR-18-03.
