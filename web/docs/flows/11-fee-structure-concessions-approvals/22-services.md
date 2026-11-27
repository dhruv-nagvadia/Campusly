# 22. Services

Flow folder: `11-fee-structure-concessions-approvals` | Brief: `0-requirements.md` (sections 3, 4, 9) | SRS: Phase 18 (US-18-01 to 08, BR-18-01 to 04) | Surface: client web staff app (1440 x 900), with sidebar. Route: `/schools/:schoolId/fees/services` (menu `/school/services`). Part of **Flow 11b**.

Role: Accountant (adds and edits services, enrols), Principal (switches a service on or off, reads), Administrative Officer (enrols, reads), Department head of the service's department (sees and enrols, stops their own services only), Cashier, Trustee (all levels) read only.

## Purpose
List the optional services the school sells (transport, lunch, hostel, kit), what each costs per option, and who is enrolled, so the office can enrol or stop a child and the fee plan bills only the months used.

## Entry and exit
- Comes from: sidebar Fees, Home (later), a child's Fees tab ("Enrol in a service")
- Goes to: 23 Add or edit service, 24 Enrol, Stop and Change option dialogs, 19 Student fee plan

## Fields and content
- Two tabs: **Services** and **Enrolments**.
- **Services:** one card per service (table on wide screens): name, department, fee head, billing (**Monthly** or **One-time**), options with fee ("Zone A Rs 1,200 per month"), number enrolled, **Offered** switch (Principal), status badge **Offered** or **Not offered**, badge **Boarding** when the service makes the child a boarder. Buttons **Add service** (Accountant), **Edit** on each card (Accountant), **Enrol a student** (roles that enrol).
- **Enrolments:** filters Service, Status (Active, Stopped), Class, search by student name or admission number; table of student, class, service, option, from month, last billed month, status, entered by. Row buttons **Change option** and **Stop** on Active rows (roles that may), link on the student name to the Fees tab. Phone: cards.
- A banner "You see the services of your department." for a department head.
- Parent requests are not built: nothing in this screen mentions a request until the Parent app exists.

## Rules and validation
- A service is **switched off, never deleted**. Switching off stops new enrolments only; children already enrolled keep their service and bills.
- **Offered** is changed by the Principal only. Others see the switch disabled with "Only the Principal switches a service on or off."
- Fees of an option are fixed for the year once the first enrolment on it is billed ("Fees are fixed for the year once billing starts."). A fee change for a new year needs a Trustee request like a structure (not built; open item).
- Department heads come from Flow 5 (the head set on the department). A person who heads the department sees and acts on that department's services only.
- A child is enrolled in a service once at a time; a new option is a **change**, not a second enrolment.
- Every add, edit, switch, enrol, change and stop writes a log event and a message to the department head (outbox only in the mock).

## States to build
Services default, Not offered, Boarding badge, Locked fees, Enrolments default, Filtered, Empty services ("No services yet"), Empty enrolments ("No enrolments yet"), Department-head view, Read only, Loading, Error, Phone cards.

## Locked fields
- **Add service**, **Edit**: hidden for roles that cannot, with the reason "Needs fee setup permission." as the page line for read-only roles.
- **Offered** switch: disabled for everyone but the Principal, with the reason.
- **Stop** and **Change option**: disabled in a closed year ("This academic year is closed.").

## Exact copy
- Services
- Optional services a family can choose, billed by the month for the months used.
- No services yet
- Add a service such as transport or lunch.
- Offered
- Not offered
- Only the Principal switches a service on or off.
- You see the services of your department.
- Fees are fixed for the year once billing starts.

## Components
Page header, tabs, card and table (cards on phone), badge, switch, select, search field, button, `QueryState`.

## Research notes
Brief sections 3 (Service and options), 4, 9; SRS US-18-01 to 08, BR-18-01 to BR-18-04.
