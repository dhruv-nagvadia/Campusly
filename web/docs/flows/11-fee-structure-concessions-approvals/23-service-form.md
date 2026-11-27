# 23. Add or edit service

Flow folder: `11-fee-structure-concessions-approvals` | Brief: `0-requirements.md` | SRS: Phase 18 (US-18-01, 02) | Surface: client web staff app, **drawer** over screen 22 (right side, 560 wide; full screen on phone). Part of **Flow 11b**.

Role: Accountant (add and edit). Everyone else reads on screen 22.

## Purpose
Define a service once for the school: what it is, who runs it, which fee head and account it is paid into, and the options a family can choose with their fee.

## Entry and exit
- Comes from: 22 (Add service, Edit)
- Goes to: back to 22 with the toast "Service saved"

## Fields and content
- **Name** (required, 2 to 60 characters, unique in the school, letters, numbers, spaces and . & ' ( ) / - only). Example: "School transport".
- **Description** (optional, up to 200 characters).
- **Department** (required, select from the school's departments of Flow 5; shows the head's name under the select, or "No head set" with a hint).
- **Fee head** (required, select from active heads of type **Optional service**; the receiving account is shown under it, read only, because it comes from the head).
- **Billing** (read only line, as built): **Monthly** (fee per month used) or **One-time** (fee once). It comes from the fee head (a head with billing One-time bills once; Monthly (service) bills each month used), so it is shown disabled with that reason instead of being a choice.
- **Makes the child a boarder** (switch, off by default): when on, an Active enrolment moves the child to the Boarder amounts of the fee structure.
- **Options** (1 to 8 rows): **Label** (required, unique in the service, up to 40 characters, for example "Zone A") and **Fee** (rupees, whole numbers, 1 to 99,99,999). **Add option**, remove on rows that have no enrolment. A service with one choice has one option, for example "Standard".
- Buttons **Cancel**, **Save**.

## Rules and validation
- Name unique per school ignoring case. Labels unique inside the service. At least one option.
- An option's **fee is disabled** (with "Fees are fixed for the year once billing starts.") once an enrolment on it has been billed. Its label can still be corrected.
- An option with an enrolment cannot be removed (the remove button is disabled with "Children are enrolled on this option.").
- The fee head, billing and department of a service with an enrolment cannot be changed (disabled with the reason "A child is enrolled. These cannot be changed.").
- A closed year does not lock the definition (services belong to the school), but a closed year takes no new enrolments.
- Server repeats every rule; field errors appear under the field and focus moves to the first.

## States to build
Add default, Edit default, Locked fees, Locked head, Option with enrolment, Name taken ("A service with this name exists"), Field errors, Saving, Loading, Error.

## Locked fields
- Head account: read only (comes from the head). Fee, remove, head, billing and department as above.

## Exact copy
- Add service / Edit service
- Name
- Department
- Fee head
- Billing
- Monthly
- One-time
- Makes the child a boarder
- Options
- Add option
- Service saved
- A service with this name exists
- Fees are fixed for the year once billing starts.

## Components
Drawer, text field, text area, select, radio group, switch, repeater rows, button, alert.

## Research notes
Brief section 3 (Service and options); SRS US-18-01, US-18-02, BR-18-04.
