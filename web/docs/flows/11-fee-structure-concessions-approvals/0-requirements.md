# Flow 11: Fee structure, optional services, concessions and approvals: requirements brief

Written 2026-10-18. Sources: SRS Phase 17 (Fee heads and fee structure approval), Phase 18 (Optional services and concessions) and Phase 21 (Approvals engine, maker-checker) from the SRS artifact; `docs/reference/roles-and-approvals.md`; Flow 4, 5, 9 and 10 briefs and code as built; RTE Act 2009 s.12(2); Gujarat Fee Regulatory Committee (FRC) rules (SRS open question: study needed). **Status: brief only. Nothing is built. Questions in section 13 wait for the user.**

Naming: in this app "Billing" (`src/features/billing`, `domain/billing.ts`) means what Campusly charges a Trust. School fees use the words **Fees**, **fee structure**, **fee head**, **fee item** and a new folder `src/features/fees`; never reuse the billing names.

## 1. Purpose and roles
Define everything a school charges, get it approved before any student is billed, bill optional services only for the months used, give discounts by rule or by approved request, and provide **one approvals engine** that every sensitive action uses (fee structures and concessions now; receipt cancellation, refund, fine waiver and ad-hoc charges when Flow 12 raises them).

| Role (our key) | Can do |
|---|---|
| Accountant (`accountant`) | Fee heads, fee structures (create, copy, submit, revise), services and their fees, enrol or stop students in any service, raise concessions, import opening dues, view receiving accounts masked. Raises requests, never approves them |
| Principal (`principal`) | Reviews structures (send to Trustee or return), switches services on or off, approves concessions within the matrix limit, approves other Principal-level requests, delegates to a Vice Principal |
| Trustee, level Owner | Receiving accounts, approval matrix and OTP limits, delegation, concession rules, approves and locks structures and service fees, approves Trustee-level requests |
| Trustee, level Approver | Approves and locks structures, approves Trustee-level and Principal-level requests. Cannot edit the matrix |
| Trustee, level Full access / View only | Views heads, structures, history. No approve buttons (confirm Full access, question Q3) |
| Cashier (`cashier`) | Views fee heads and approved structures only (collection is Flow 12) |
| Administrative Officer | Views approved structures; enrols in Lunch, Day boarding and Kit services |
| Department head: Transport Manager, Hostel Warden, Coordinator | Enrol, approve, reject and stop enrolments of their own department's service only. Departments and heads come from Flow 5 |
| Vice Principal | Approves Principal-level requests only while delegated |
| Parent | Requests and stops services, sees dues. **Parent screens belong to the phone apps and Flow 12; not in this flow** (Q9) |
| System | Request numbers, approver choice from the matrix, maker check, OTP, billing from approved structures, recalculation of unpaid dues, reminders |

## 2. Upstream (must exist)
| Need | From | Flow | Built? |
|---|---|---|---|
| Trust, schools, Principal per school, trustee levels | 3, 4 | 3, 4 | yes |
| Academic year with terms, classes, divisions (Current, Upcoming) | 6 | 6 | yes (Bopal 2026-27 Current, 2027-28 Upcoming) |
| Departments with heads (Transport, Hostel, Accounts) and staff | 5 | 5 | yes |
| Students with admission number, class, family (siblings), RTE flag, category | 9 | 9 | yes. **Missing: staff ward link, day scholar or boarder** (Q4) |
| Students who join the Upcoming year, advance paid, registration fee receipts REG/YY/NNNN | 10 | 10 | yes. Admission fee amount is **typed** by the Principal until this flow (Flow 10 QD2) |
| School receipt prefix and first number (school settings) | 4 | 4 | yes, per school (conflict C2) |
| OTP rules (6 digits, 5 min, 5 tries, 15 min lock), outbox, `logEvent` | 1 | 1 | yes, reused for approval OTPs |
| Payment gateway, receipts, counter | 12 | 12 | later |
| Parent app, Management app | apps | later | later |

## 3. Data collected
Money is stored in **paise** (SRS); screens show whole rupees with the Indian grouping already used by the app.

### Receiving account (Trust level)
account holder, short name, bank, account number (masked to last 4 for everyone except the Owner), IFSC (11 characters, 4 letters, 0, 6 characters), PAN (10, AAAAA9999A), receipt prefix (unique in the Trust, up to 12 characters, fixed after the first receipt), last receipt number, active. One per legal entity that receives money (Trust, transport firm, caterer). The main account is created from the Trust profile. Never deleted once used; only made inactive.

### Fee head (Trust level)
name (unique in the Trust, not case sensitive, up to 60), code (3 capital letters, default first 3 letters), type **Compulsory, One-time, Optional service, Ad-hoc, System**, billing **Per instalment, Annual, One-time, Monthly (service), As charged**, receiving account (required), refundable flag, active. Three system heads are created with the Trust and cannot be edited or deleted: **Late fine, Cheque bounce charge, Opening balance (previous year)**. Type is locked once the head is used. A used head can only be made inactive.

### Fee structure (per school, academic year, class group)
name, classes covered (a class is in **one** structure per year), instalment plan **Monthly 12, Quarterly 4, Half-yearly 2, Annual 1**, FRC applies (switch), FRC-approved annual fee and FRC order reference, status **Draft, Principal review, Trustee approval, Approved, Returned, Superseded**, locked, version, prepared by, history (append only).
- **Amounts** per head and **student category** (base, Boarder, Staff ward, RTE ... see Q4), whole rupees up to 99,99,999, at least one compulsory head with an amount.
- **Instalments** generated from the plan: label (Q1, Term 1, Apr 2027), months covered, due date (default the 10th of the first month of each period; inside the year, increasing).
- Per-instalment heads split evenly, rounded down to Rs 10, the remainder in the last instalment. Annual heads fall in the first instalment. One-time heads (admission fee, caution deposit) bill only students who **joined in that year**.
- Compulsory total must not be above the FRC-approved fee when FRC applies; Optional and Ad-hoc heads are never counted (BR-17-05).
- Copy last year: Draft per old structure, compulsory heads plus a percentage (0 to 50, default 8, rounded to Rs 100), one-time unchanged, classes that no longer exist skipped and listed.
- Revision of a locked structure: new Draft version, reason, FRC order reference, "effective from" instalment, old and new side by side. Approval makes the old version Superseded and re-bills only unpaid instalments from that point.

### Student fee item (created only from approved sources)
student, year, head, instalment, amount, concession, paid, balance, due date, source **structure, service, ad-hoc charge, opening balance**, structure version, request number where one applied. Receipts (Flow 12) are never changed by a recalculation; a difference becomes credit or a new due.

### Opening dues import
file name, batch id, imported by and on, rows (admission number, amount, belongs-to year, remarks). Negative amount = opening advance. Preview with row errors, duplicates skipped unless Replace (only when nothing is paid), up to 5,000 rows, .xlsx or .csv. Reversal of a batch needs Principal approval and removes only unpaid opening items. Creates one "Opening balance <year>" item per student under the system head, due on the first day of the current year, collected **before** current fees (BR-17-10).

### Service (per school) and options
name (unique in the school), description, fee head (type Optional service), receiving account, department, offered (Principal), parents can request, billing monthly or one-time, options (label, fee per month, year). Fees are fixed for the year once the first enrolment is billed; a new year's service fees need Trustee approval like a structure. Enrolment: student, year, option, from month, to month, status **Requested, Active, Stopped, Rejected**, requested by, decided by, reason. A changed option is a new row. Billing is by **whole months** from the start month to the last billed month.

### Concession rule (Trust level) and student concession
Rules: sibling, staff ward, RTE 12(1)(c), merit, hardship; each with how it works, percent, heads it applies to, automatic or with approval, on or off. **Automatic:** sibling (10 percent on tuition, every child except the eldest by class, same branch, twins by earlier admission number; needs one linked family) and RTE (100 percent on tuition, computer and lab, examination; no sibling concession on top). **By hand** (staff ward, merit, hardship): percent or fixed amount (not both), source of funds (Trust scholarship fund, Welfare fund, Alumni fund, Government scholarship with scheme and reference, Waived with no fund), reason of 10 or more characters, document (PDF, JPG, PNG, 5 MB), status **Pending, Approved, Rejected, Ended**, request number. One hand-granted concession of the same type per student per year. A concession never exceeds the item amount; a fixed amount is spread over the target items in proportion. Credit (from a stopped service or a late concession) is kept per student and adjusted against the next due.

### Approval matrix, request, history, delegation (Phase 21)
- **Matrix** per Trust: action type, ordered bands (up to amount, approver role), OTP above amount (0 means always). Defaults: concession up to Rs 5,000 Principal, above it Trustee; fine waiver up to Rs 2,000 Principal, above Trustee; receipt cancellation Principal; refund always Trustee; fee structure fixed as Principal review then Trustee; OTP above Rs 10,000 (waiver Rs 5,000, refund always). An amount equal to a band limit belongs to the **lower** band. Only an Owner edits the matrix.
- **Request:** `REQ-nnnn` (one running series per Trust), action type, school, record reference, amount (a percent concession counts as the rupee value for the rest of the year), title, detail, up to 5 attachments, maker, approver role, stage, status **Pending, Info requested, Approved, Rejected, Withdrawn**. One open request per record.
- **History** (append only): Raised, Asked for information, Replied, Approved, Rejected, Withdrawn, with actor, note, on behalf of, OTP used, time. Requests and history are never edited or deleted.
- **Delegation:** from, to (another accepted member), role covered, until date (today or later), on or off, ends by itself the day after. A delegate can never approve a request they raised.
- Action types are a registry so later modules add theirs (purchase order, payroll, TC) without new screens.

## 4. Statuses and rules (SRS)
- No fee structure bills a student until a Trustee approves it; the Principal only reviews (BR-17-01, 02, 09, BR-21-09). Preparer or submitter never reviews or approves (BR-17-03). If the Principal prepared it, the review step goes to a Trustee.
- An approved structure is locked for the year; any change is a revision with the same steps (BR-17-04). Closed years are read-only.
- Only compulsory heads count for FRC (BR-17-05). A class is in one structure per year (BR-17-06). One-time heads bill only students who joined that year (BR-17-07).
- Used heads and accounts are never deleted (BR-17-08); a receiving account's prefix is fixed after the first receipt (BR-17-09).
- Services are opt-in per student with an Active enrolment (BR-18-01); whole months only (BR-18-02); a parent request creates no fee until the department approves (BR-18-03); service fees fixed once billing starts (BR-18-04).
- Sibling: every child except the eldest (BR-18-05). RTE: 100 percent on the RTE heads, no sibling on top (BR-18-06). A hand-granted concession changes nothing until an approved request exists, on **every** path including the API (BR-18-07, BR-21-02). Total concession on an item never above the item amount (BR-18-08). Rule or concession changes touch **unpaid** instalments only (BR-18-09). Every scholarship names its source (BR-18-10).
- The maker never approves, in any role, workspace or as delegate (BR-21-01). Approver role comes only from the matrix (BR-21-03). OTP above the limit (BR-21-04). Reject and Ask info need a note (BR-21-05). Owner or Approver trustees can approve Principal-level requests; View only and Full access cannot approve (BR-21-06, Q3). A delegate approves only until the end date and is recorded as delegate (BR-21-07). Only an Owner changes the matrix or delegation (BR-21-10). An approval is applied once even if two approvers act together (US-21-16).
- Approval OTP: 6 digits, 5 minutes, 5 wrong tries lock that request for that user for 15 minutes, resend after 30 seconds. Reuse `services.ts` OTP code.
- Reminders (derived when read, nothing is sent in the mock): approvers after 2 working days, maker after 2 working days on Info requested, Owner list "Overdue approvals" after 7 days.

## 5. Downstream
| Consumer | Uses | Flow / phase |
|---|---|---|
| Fee collection, counter, receipts, dues, defaulters, parent fees | Student fee items, credit, opening balance, receiving account and prefix per head, "No approved structure" warning | 12 (P19, 20, 22) |
| Admission | Admission fee amount from the structure's one-time head; RTE pays nothing; advance paid in Flow 10 adjusts against it (Q5) | 10 (built) |
| Student records | Fees tab with the fee plan; fee dues column on the Students list | 9 (built) |
| Transport, Hostel, Library, Canteen modules | Service enrolments set the zone option and stop on leaving | 17+ |
| TC and promotion | Services stop after the leaving month; no-dues check | 16 |
| Reports, Tally | Compulsory vs optional totals for fee regulation, concession value per rule | P61 to P64 |
| Approvals inbox | Every approval type: record corrections (A1), admission decisions (A3 to A5), registration receipt cancel (A6), fee requests | all |
| Home tiles | Principal "Waiting for you", Accountant "fees today, cancel requests", Trustee "Waiting for you" | 3, 10 (extend) |

## 6. Documents
Concession request: income certificate, mark sheet, staff ID or similar (PDF, JPG, PNG, up to 5 MB, up to 5 files). The FRC order reference is text only; the order file is not kept in this release.

## 7. Notifications (SRS; the mock writes them to the outbox only, as in earlier flows)
Structure submitted (Principal); sent to Trustee (Owners and Approvers); returned or rejected (Accountant); approved and locked (Accountant, Principal); fees published and structure revised (parents, with Flow 12); service requested, approved, rejected, stopped, enrolled by office (department head, parent); concession sent, approved, rejected; OTP for approval (SMS to the approver's own mobile); delegation on or off; reminders; request pending more than 3 days. All templates need DLT approval before real sending.

## 8. Legal and compliance (India)
- Gujarat FRC: the school may not bill compulsory fees above the FRC-approved fee; what counts as compulsory vs optional needs a study (SRS). Until then only heads of type Compulsory count (Q1).
- RTE Act s.12(2): RTE fees are claimed from the State; the full amount is recorded as an RTE concession, never as a parent due.
- GST on school fees, TDS and invoice layout: accountant review, not in this release.
- DPDP: concession documents contain income details of minors' families; show only to roles that approve or raise them; every view of a document is logged.
- Audit: every create, edit, submit, return, approve, revise, import, rule change and delegation writes `logEvent`.

## 9. Edge cases
Class with no approved structure (banner on Fee structures, warning on the student plan, nothing billed); student joins after approval (billed from the same structure on admission confirm and on a class change); revision that lowers a paid instalment (credit); two approvers at once (applied once); maker holds Accountant and Principal roles (still refused); Principal prepared the structure (goes straight to a Trustee); Principal of another school never sees the request; approver leaves or a Principal handover (waiting requests move to the new Principal and the count is shown, Flow 4 open point); sibling in another school of the Trust (no sibling concession, same branch only); families not linked (no sibling concession, merge families in Flow 9 first); elder sibling leaves (next child loses the concession on unpaid instalments only); student leaves (services stop); service joined in November on a quarterly plan (2 months billed, due date moved so no fine for a date before joining); year closed (read-only); import twice; delegation date passes; OTP wrong five times; request for a record that changed (cannot apply, approver rejects); admission advance paid before a structure existed (Q5).

## 10. Decisions
Carry-over decisions: maker never approves; approvals follow the Release 8 matrix; Trustee approvers are Owner and Approver; fee structure is two steps (`docs/reference/roles-and-approvals.md`).

User answers 2026-10-18:
1. **Q2 Scope: split.** **11a** = approvals engine, fee heads and receiving accounts, structures, revisions, opening dues, concession rules and hand-granted concessions, student fee plan, Home tiles. **11b** = optional services (screens 14 to 16), started only after the user's go-ahead, office enrolment only until the apps exist. Concession rules and the fee plan stay in 11a; the fee plan shows services as an empty section until 11b.
2. **Q1 FRC: block, with a switch.** "FRC applies" per structure; when on, Submit for review is disabled above the FRC-approved fee with the reason; when off, no FRC amount is asked.
3. **Q4 Categories: add to the student.** Staff ward (the staff member is picked; set by the Administrative Officer or Accountant; visible only to fee roles) and day scholar or boarder (set by the Hostel service in 11b; until then "Day scholar" for everyone). New or existing comes from the join year; management quota comes from the admission.
4. **Q6 Inbox: list and link.** The shared Approvals inbox lists every type; corrections (A1) and admission requests (A3 to A6) open their existing screens; only the new fee requests use the new request engine. No rewrite of Flows 9 and 10.

5. **Defaults accepted (user, 2026-10-18)** for Q3 (only Owner and Approver approve), Q5 (admission fee from the structure, advance recorded against it), Q7 (main account takes the school prefix; Owner only manages accounts), Q8 (matrix defaults, up to 3 bands), Q9 (staff-only flow), Q10 (whole months, no 15th rule, every month billed; this one belongs to 11b).

Working rules I added while writing the screen docs (flagged so they are not silent): (a) a student gets **one** category amount row, chosen in this order: Boarder, then Staff ward, else the base amounts; RTE is never a category row, it is a concession (BR above); (b) concessions apply to an item in this order: RTE (and then nothing else), sibling, approved hand-granted, then the cap at the item amount; (c) approved structures bill every Active student of the covered classes in the structure's year (for an Upcoming year, the students admitted into it), and a student who joins later is billed at admission confirmation or class change; (d) the admission advance paid in Flow 10 is stored as paid against the structure's Admission fee item, so it cannot be billed twice; (e) in 11a every item is unpaid except an admission advance, because receipts arrive in Flow 12; (f) the **Main account** has no prefix of its own, its receipts use each school's prefix from School settings (Flow 4), and only extra accounts carry their own prefix (resolves Q7 for a Trust with several schools); (g) the request engine's action types in 11a are fee structure review and approval, structure revision, concession, concession end, concession rule change and opening dues reversal, with the matrix rows for cancellation, refund, waiver and ad-hoc charge present but raised only by Flow 12; (h) reject, ask info, reply and withdraw notes need 10 or more characters (the SRS says 10 for return and reject; Flow 10 used 5); (i) a change to a concession rule is a request to another Trustee and applies from the next unpaid instalment; (j) a matrix band change applies to new requests only, an OTP limit change to pending and new ones; (k) a Trustee delegation can go to an accepted member at Owner, Full access or Approver level, a Principal delegation to a Vice Principal of the school.

Screen docs for 11a were written on 2026-10-18 (docs 1 to 21 in this folder). Flow 11b screens (22 to 24) are not written. The Fees menu gets two new items at build: "Fee heads" and "Opening dues"; "Approvals", "My requests", "Approval rules", "Fee structures" and "Concessions" switch from `/planned/...` to real routes.

## 11. Open, non-blocking (built with the stated default, shown as configurable)
- Pro-rating of a mid-term joiner: whole months from the start month (SRS assumption). Not decided: charge a month in full if the student joins after the 15th; bill vacation months for transport and lunch.
- Sibling concession on tuition only, 10 percent for every non-eldest child; whether other heads are included and whether the third child gets more.
- Whether a rule-based and a hand-granted concession may stack on one head, and a maximum total percent (default: both apply, capped at the item amount).
- Hand-granted concessions are approved once per year and raised again next year (SRS assumption).
- Staff ward: all staff or confirmed staff only, how many children.
- How RTE reimbursement from the State is recorded and at which year's rate.
- Notice period for leaving a service (default none: the earliest last month is the current month).
- Default due day (10th) and default increase (8 percent) per Trust or fixed.
- Who is the "department head" of a service in a small school where one person holds several roles (default: the head of department chosen in Flow 5, or the Accountant).
- Approval for very large amounts by two Trustees; automatic escalation after N days; minimum OTP that cannot be switched off; same-day receipt cancellation by the Cashier with a lighter rule; later action types to add first (purchase order, payroll, TC, marks correction, circulars).
- Opening dues as one total per student (default) or split by head.

## 12. Screens (proposed, docs 1 to 20; numbers fixed when the docs are written)
**Flow 11a (screen docs written 2026-10-18, docs 1 to 21):**
- *Approvals (build first, everything else depends on it):* 1 Approvals inbox, 2 Request detail, 3 Decision boxes (Approve with OTP, Reject, Ask info, Reply, Withdraw), 4 My requests, 5 Approval rules, 6 Delegation while away.
- *Fees (Phase 17):* 7 Fee heads and receiving accounts, 8 Add or edit fee head, 9 Add or edit receiving account, 10 Fee structures, 11 Structure builder, 12 Structure detail and approval view, 13 Copy last year, 14 Revision, 15 Opening dues import.
- *Concessions (Phase 18, rules and hand-granted only):* 16 Concessions (Rules, Granted by hand), 17 Grant a concession, 18 End a concession, 19 Student fee plan (tab on the student profile), 20 Student fee category (staff ward), 21 Home tiles for Principal, Accountant and Trustee.

**Flow 11b (later, after the user's go-ahead; docs not written):** 22 Services, 23 Add or edit service with options, 24 Enrol, Stop and Change option dialogs.

Not in this flow: parent Services and Fees screens, Management app approvals, collection counter (Flow 12).

## 13. Questions for the user (nothing built until answered; each has the default I would build)
| # | Question | Default I would build |
|---|---|---|
| Q1 | **FRC check:** hard block when the compulsory total is above the FRC-approved fee (SRS), or only a warning that the Trustee can override? Does it apply to CBSE schools and pre-primary? Hard rules could stop a school that has no FRC order. | An "FRC applies" switch per structure (on for GSEB-style schools, off otherwise). When on, submission is blocked above the fee with the reason shown. A design-partner line is added. |
| Q2 | **Scope and order.** Phase 18 services need transport, hostel and the Parent app that do not exist yet. Build all three phases in Flow 11, or split: **11a** approvals engine, fee heads, structures, opening dues, concessions and the student fee plan; **11b** optional services (enrol, stop, change option, department decisions, parent requests later)? | Split. 11a first, 11b after your go-ahead, services enrolled by the office only (no parent requests until the apps). |
| Q3 | **Trustee levels.** The SRS has Owner, Approver and Viewer; our app also has **Full access** (edits setup, cannot approve). May Full access approve fee structures and requests, or only Owner and Approver? | Only Owner and Approver approve (as `roles-and-approvals.md` says). Full access sees everything and cannot decide. |
| Q4 | **Student fee categories.** The student record has RTE and caste category only. The SRS needs new or existing (derived from the admission year), day scholar or boarder, staff ward, and management quota. Which categories at launch, and where do they come from? Staff ward needs a link from the child to a staff member. | Add to the student: staff ward (pick the staff member, set by the Administrative Officer or Accountant, visible only to fee roles) and day scholar or boarder (set by the Hostel service). New or existing derives from the join year. Management quota comes from the admission. |
| Q5 | **Admission fee and advance.** Flow 10 asks the Principal to type the admission fee (starts at Rs 10,000). Once a structure exists it should come from the structure's one-time Admission fee head. What happens to the advance a parent already paid before the structure existed? | When an approved structure covers the class, the offer amount becomes the structure's Admission fee, disabled with the reason (the screen 12 rule). Money already paid is recorded as that head's payment and any balance falls in the first instalment. |
| Q6 | **Approvals inbox and the old screens.** Flow 9 corrections (A1), Flow 10 admission decisions (A3 to A5) and registration receipt cancels (A6) have their own screens. Fold them into the shared inbox now (rewrite), or list them in the inbox as links and keep their screens? | The inbox lists every type; A1 and A3 to A6 open their existing screens (no rewrite). Only the new fee types use the new request engine. |
| Q7 | **Receipt prefix.** Flow 4 has one receipt prefix per school. The SRS gives each receiving account its own series. Replace the school prefix by account prefixes, or keep the school prefix for the main account? Who may add accounts: Owner only, or the Accountant with approval? | The main receiving account takes the school prefix; extra accounts (transport firm, caterer) have their own; Owner only adds or changes accounts. REG/YY/NNNN registration receipts stay as they are. |
| Q8 | **Approval limits and bands.** Defaults: concession up to Rs 5,000 Principal, above Trustee; fine waiver Rs 2,000; cancellation Principal; refund Trustee; OTP above Rs 10,000. More than two bands allowed? | These defaults, up to 3 bands per action, OTP never fully switchable off for refunds. |
| Q9 | **Parent side.** Fee dues, service requests and payment are for the Parent app and Flow 12. Confirm Flow 11 is staff-only. | Staff-only. A parent sees nothing new in this flow. |
| Q10 | **Mid-term joiners and vacations.** Whole months from the start month (SRS), a month charged in full if the child joins after the 15th, vacation months (May) billed for transport and lunch? | Whole months from the start month; no 15th rule; every month of the academic year is billed. Added to the design-partner list. |

Questions that only a school can answer are added to `docs/reference/design-partner-questions.md` as lines #30 onward when the flow is built (instalment pattern and due day, increase percent, sibling heads and percent, staff ward rule, notice period, mid-term pro-rating, vacation billing, RTE reimbursement record, who is department head in a small school).

### Conflicts found while reading (reported, none decided silently)
- **C1** Trustee levels: SRS three, app four (Q3).
- **C2** Receipt prefix per school (built in Flow 4) against per receiving account (SRS) (Q7).
- **C3** The student record has no staff ward or boarder flag (Q4).
- **C4** Flow 10 typed admission fee against the structure amount (Q5).
- **C5** Approvals already exist as separate screens (Q6).
- **C6** The SRS lists the Management app and WhatsApp push for approvals. Mobile apps are undecided, so this flow is web only, with SMS OTP written to the dev panel inbox.
- **C7** Approvals for receipt cancellation, refund, fine waiver and ad-hoc charge have rows in the matrix but are raised by Flow 12. Flow 11 builds the engine, the registry and the matrix rows; no screen raises them yet.
- **C8** The SRS data table calls each fee head and structure "per Trust"; heads are Trust level, structures are per school (SRS FR-17-04). Built that way.

## 14. API contract (draft; mock mirrors REST, `VITE_API_MODE=http` stays possible)
Final shapes are written here when the build starts, after Q1 to Q10. Resources planned, all under `/trusts/:trustId` or `/schools/:schoolId`, errors with the app's usual codes (`VALIDATION`, `FORBIDDEN_ROLE`, `LOCKED`, `NOT_FOUND`, `CONFLICT`):
- **Receiving accounts and heads** (Trust): `GET/POST /fees/accounts`, `PATCH /fees/accounts/:id`, `GET/POST /fees/heads`, `PATCH /fees/heads/:id`.
- **Structures** (school): `GET/POST /fees/structures?yearId=`, `GET/PATCH /fees/structures/:id`, `POST .../copy`, `POST .../submit`, `POST .../revisions`, `GET .../history`.
- **Student plan:** `GET /students/:id/fee-plan?yearId=`.
- **Opening dues:** `POST /fees/opening-dues/preview`, `POST /fees/opening-dues`, `POST /fees/opening-dues/:batchId/reversal`.
- **Services** (11b, built as): `GET/POST /schools/:id/fees/services`, `PUT .../services/:svid`, `PUT .../services/:svid/offered`, `GET/POST .../services/enrolments`, `GET .../services/students?q=`, `POST .../services/preview`, `PUT .../services/enrolments/:eid/option`, `POST .../services/enrolments/:eid/stop`.
- **Concessions:** `GET/PATCH /fees/concession-rules`, `GET/POST /fees/concessions`, `POST .../:id/end`, `GET /fees/scholarship-sources`.
- **Approvals:** `GET /approvals?filter=for-you|others|mine|all&type=`, `GET /approvals/:id`, `POST /approvals/:id/{approve,reject,ask-info,reply,withdraw}`, `POST /approvals/:id/otp`, `GET/PUT /approvals/matrix`, `GET/PUT /approvals/delegation`.
- Server rules (all in `src/domain` and the handlers, never in pages): maker check, matrix routing, OTP, one open request per record, apply-once, refusal of any controlled change without an approved request, structure state machine, billing only from Approved, recalculation of unpaid items only.

Build order once the questions are answered (per `docs/rules/6-working-process.md`): data dictionary rows, screen docs, then `domain/fees.ts` and `domain/approvals.ts` with tests, mock tables and seed (Bopal Current year gets approved structures for every class, the Upcoming year gets drafts and one structure in each status, a few approved and pending concessions and requests; `DB_VERSION` is bumped), endpoints, pages, menu items `Fee structures`, `Concessions`, `Approvals`, `My requests` and `Approval rules` switched from `/planned/...`, then check, build and a browser pass at 375, 768, 1440 and 1920 in Light and Dark.

## 15. As built (Flow 11a, 2026-10-18)
Built: screens 1 to 21 (see `docs/flows/README.md`, Flow 11). Not built: Flow 11b (services, screens 22 to 24).
- **Request engine:** one `approvalRequests` table (REQ-nnnn numbers, `seq` unique), matrix of the Trust with up to 3 amount bands per action and an OTP limit, delegation while away (Trustee and Principal scopes), apply-once on approval, one open request per record. A **structure goes in two requests**: the review request (Principal) closes as Approved and the server raises a new request for a Trustee (Owner or Approver). A rejected structure goes back to **Returned**; the maker edits and submits again.
- **Who approves:** Owner and Approver only (Q3). Full access sees the inbox and cannot decide ("Your access level cannot approve."); View only has no Approvals item.
- **Billing:** structure items are created the first time a plan is read, a concession is quoted, or an admission is confirmed (`ensureBilled`, lazy to keep the saved demo database small, 2.8 MB). Unpaid items recalculate when a rule, family link, category or concession changes; paid amounts never change.
- **Admission fee (Q5):** when an approved structure covers the class, the Flow 10 offer amount is the structure's base Admission fee (rupees), shown disabled in the decision drawer and forced on the server; the advance paid is recorded as a credit and set against the Admission fee item when the student is confirmed. RTE pays nothing. The waitlist offer drawer still uses the typed default (not changed).
- **Fee roles on the student profile:** Accountant and Cashier open a child read only (identifiers masked) so they can read the Fees tab; the Fees tab needs a fee role (`can.viewFees`).
- **Money:** paise in every DTO; the screens use `formatPaise`.
- **Mock only:** the OTP codes go to the outbox; nothing is sent. Opening dues are one total per student and head from the file (no split by instalment). Concession documents keep the file name only.
- **Added to the Flow 10 and 9 code:** `StudentCan.viewFees`; `admissionFee` on the decision panel; family moves recalculate unpaid items.

## 15b. As built (Flow 11b, 2026-10-18)
Built: screens 22 to 24 (services list with Enrolments tab, add or edit service drawer, Enrol, Change option and Stop service modals) and the Services card on the child's Fees tab (screen 19). Staff only; there are no parent requests (the Parent app does not exist yet).
- **Tables:** `services` (school, name, description, department, fee head of type Optional service, billing taken from the head, boarding switch, offered, options with id, label and fee in paise) and `serviceEnrolments` (service, option, student, year, first and last month billed as "2026-10", status Active or Stopped, who and when, stop reason, `previousId` when an option was changed). A fee item made by an enrolment has `source: 'service'` and `enrolmentId`. `DB_VERSION` is 16.
- **Billing:** whole months only (BR-18-02). The months of the year are shared between the instalments of the child's approved structure (12 months in 4 instalments are 3 months each); a monthly service bills the months of each instalment inside the enrolment, a one-time service bills once in the instalment that holds the from month. With no approved structure the service bills month by month on the 10th. A due date is never earlier than the 10th of the from month. The rules are in `src/domain/services.ts` (pure, tested); `billEnrolment` in `src/mock/feeService.ts` writes the items and is run again when a structure bills the child.
- **Change option:** the old row ends the month before and a new row starts (both kept); changing in the month the row started, or on a one-time fee, replaces the option in place. **Stop:** the last month billed is the current month or later; unpaid items after it are removed or lowered, a paid amount above the new figure becomes credit (shown on the fee plan, Alert "Credit"). Stopping a one-time fee cancels it.
- **Boarding:** an Active enrolment on a service with "Makes the child a boarder" gives the child the Boarder amounts of the structure (`studentCategory(db, studentId, yearId)`); unpaid items recalculate on enrol, change and stop, and the fee category drawer shows "Boarder". The seeded middle, secondary and senior structures have a Boarder tuition column.
- **Who:** the Accountant adds and edits services and enrols; the Administrative Officer enrols; the Principal switches a service on or off (and only reads otherwise, although they head the Academic department); the Cashier and Trustees read; a department head (`department.headStaffId`) sees and acts on their own department's services only, with a banner. Closed year: Enrol, Change option and Stop are disabled with "This academic year is closed."
- **Locks:** an option's fee, its removal, and the service's fee head, department and boarding switch are fixed once an enrolment exists ("Fees are fixed for the year once billing starts.", "Children are enrolled on this option.", "A child is enrolled. These cannot be changed."); a label can still be corrected. Name unique per school ignoring case (`DUPLICATE_NAME`). Errors on option rows are keyed `options.0.label` and `options.0.fee`.
- **Seed (Demo School Bopal, Current year):** Transport (3 zones, 8 enrolments including one changed option and one stopped), Lunch, Hostel (boarding, 2 boarders), Sports kit (one-time), Library membership (one-time, head Meera Joshi), Summer camp (not offered); heads `HOS` Hostel fee and `ACT` Activity fee were added.
- **Not built:** a Trustee request to change a service fee for a new year (the fee is edited before billing starts or fixed for the year), parent requests, a notice period (a stop counts from the current month), an instalment split of service items on the Fees tab (the Services card shows what each enrolment billed).
- **Menu:** Fees group item "Services" (`/school/services`); department staff have it under "My department".
