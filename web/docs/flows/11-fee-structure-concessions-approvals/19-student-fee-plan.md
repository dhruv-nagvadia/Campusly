# 19. Student fee plan (Fees tab)

Flow folder: `11-fee-structure-concessions-approvals` | Brief: `0-requirements.md` | SRS: Phase 17 (US-17-13) and Phase 18 (US-18-14) | Surface: client web staff app (1440 x 900); new tab "Fees" on the Flow 9 student profile `/schools/:schoolId/students/:studentId`.

Role: Accountant, Principal, Trustee (all levels, read), Cashier (read), Administrative Officer (read). Class teachers, Receptionist and Counsellor do not see the tab.

## Purpose
Explain a child's dues to a parent on one screen: what the structure charges, concessions, what is paid and what is left, per instalment.

## Entry and exit
- Comes from: the student profile tab, the Students list later (dues column), a request detail
- Goes to: 17 Grant a concession, 20 Student fee category, 12 Structure detail

## Fields and content
- Year select (defaults to the current year of the student's enrolment; Upcoming for joining children).
- Header strip: structure name and version, class, category used ("Base", "Boarder", "Staff ward"), joined this year (yes or no), year totals: Fees, Concessions, Paid, Balance.
- Section **Previous year** (opening balance items) first, if any.
- A table per instalment (Q1 Apr 2027 ...): rows per head with Amount, Concession (label such as "Sibling concession 10%", "RTE 12(1)(c) 100%", "Hardship support Rs 6,000"), Paid, Balance, Due date; instalment subtotal.
- **Credit** line when the student has credit (from a lowered revision or a late concession).
- Buttons: **Grant a concession** (Accountant), **Edit fee category** (Administrative Officer, Accountant).
- Warning when the class has no approved structure for the year: "No approved fee structure for <class> in <year>. Students can't be billed until a Trustee approves one." and no compulsory dues are shown.
- **Services** card (11b, built): one line per enrolment (Active and Stopped) with service and option, fee per month or once, months, what it billed, paid and balance, and the badge. Buttons **Enrol in a service** (Accountant, Administrative Officer), and **Change option** and **Stop** on Active lines. Service items count in the Fees, Paid and Balance totals; they are not listed inside the instalment cards. Ad-hoc charges appear when Flow 12 adds them.

## Rules and validation
- Items exist only from an Approved structure, an opening import or (later) an approved service or charge. The server refuses any other source.
- Amount per head: the student's category row (Boarder, then Staff ward) or the Base amount. One-time heads only if the student joined in this year. An RTE student: every covered head is fully conceded (label RTE 12(1)(c)) and no sibling concession is added.
- Concession order: RTE, sibling, approved hand-granted, then capped at the item amount so the net is never below zero.
- Sibling: every child of the family in this school except the eldest (the highest class; same class, the earlier admission number). When a sibling joins or leaves only unpaid instalments recalculate.
- Dues recalculate for unpaid items only when a rule, family link, category or concession changes; paid amounts and receipts never change; a difference becomes credit or a new due.
- A student admitted through Flow 10: the admission fee item shows the advance already paid as Paid.
- A concession still Pending does not appear here ("Nothing changes until it is approved." is the label on a Pending concession chip).

## States to build
Default, No approved structure warning, RTE student, Sibling concession, Hand-granted concession, Pending chip, Credit, Opening balance, Joining student in an Upcoming year with no approved structure, Closed year read only, Loading, Error, Phone cards per instalment.

## Locked fields
- Grant a concession and Edit fee category: hidden for roles that cannot, disabled with a reason in a closed year.

## Exact copy
- Fees
- Previous year
- Credit
- No approved fee structure for <class> in <year>. Students can't be billed until a Trustee approves one.
- Sibling concession 10%

## Components
Tab, key-value strip, table (cards on phone), badge, alert, button, `QueryState`.

## Research notes
Brief sections 3, 4 and 13 (Q4, Q5); SRS US-17-13, US-18-14, FR-18-10, FR-18-12, FR-18-16, BR-18-05 to BR-18-09.
