# Flow 10: Enquiry, registration, admission and RTE: requirements brief

Written 2026-10-10. Sources: SRS Phase 14 (Enquiries and registration) and Phase 15 (Admission to enrolment incl. RTE) from the SRS artifact; RTE Act 2009 s.12 and s.13; DPDP Act 2023; Flow 9 brief. Scope decided by the user (2026-10-10): phases 14 and 15 only. Phase 16 (ID cards and certificates) becomes the next flow.

## 1. Purpose and roles
Capture every admission enquiry, follow it up, register the child, verify documents, decide, offer a seat, confirm the admission (student, family, enrolment and admission number created together) and admit RTE children from the state allotment list.

| Role | Can do (SRS perm) |
|---|---|
| Receptionist | Add enquiries and notes, book visits, view the board |
| Admission Counsellor | All enquiry actions, register a child, record registration fee, book visits, mark documents received, schedule interaction |
| Administrative Officer | All of the above, share link and QR, verify documents, send to Principal, confirm admission, withdraw, import RTE list, Admission settings, reassign owners |
| Coordinator | Record interaction result for own classes |
| Principal | View all, approve / waitlist / reject, approve age relaxation, extend offer, offer a waitlist seat, settings, reassign |
| Trustee (Owner, Approver) | Approve or reject management quota admissions; view all |
| Accountant | View registration fees, applications and offers; record admission fee; approve receipt cancellation |
| Parent | Public enquiry form, online registration and fee, upload documents, read offer, pay |
| System | Numbers, age check, duplicate check, seat count, offer expiry, notifications, one-transaction confirm |

## 2. Upstream (must exist)
| Need | From | Flow |
|---|---|---|
| Upcoming academic year with classes, divisions and capacity | Academic year and structure | 6 |
| Admission number format and series | School settings | 4 |
| Student, family, guardian, enrolment tables, duplicate and sibling rules | Student records | 9 |
| Documents list per student (copied on confirmation) | Student records | 9 |
| Staff directory for owner, host and class teacher | Staff | 5 |
| WhatsApp / SMS templates approved (DLT) | Platform | 1 |
| Payment gateway for online registration and offer payment | Fee module | 12 (later) |

Until the fee module (flow 12), the registration fee and admission fee are recorded as payment mode + reference on the application (SRS P15 pre-condition).

## 3. Data collected
### Enquiry
| Field | Format and validation | Req | Used later |
|---|---|---|---|
| Enquiry number | ENQ/YY/NNNN auto per branch and season | auto | reports |
| Child first name, surname | 1 to 50 letters | R | registration, student |
| Gender, date of birth | not in future | O at enquiry | age check |
| Class wanted | list of entry classes | O | seat count, age check |
| Parent name | 1 to 100 | R | guardian |
| Mobile | 10 digits starting 6 to 9; OTP on public form | R | guardian, family link |
| Channel | Walk-in, Phone, QR, Website | R | reports |
| Source | Walk-in, Website form, QR at reception, Parent referral, Newspaper ad, Hoarding, Instagram / Facebook, Google search; Referred by if Parent referral | R | advertising report |
| Stage | New, Contacted, Visit scheduled, Visited, Registered, Lost | R | board |
| Owner | staff | R | follow-ups |
| Next follow-up | date, not past, required unless Lost | R | reminders |
| Lost reason | list + note | R when Lost | reports |
| Consent | public form consent line | R online | DPDP |

### Follow-up log and campus visit
Follow-up: date, by, note, stage change, next follow-up. Visit: date (working day), time slot, host (staff), status Booked / Visited / No show / Cancelled, note; slot limit configurable (suggested 4).

### Application (registration)
Number APP/YY/NNNN; branch; academic year; enquiry link; child (first, middle, surname, gender, date of birth, class applying for, medium); previous school (name, class, TC no. optional); father and mother (name, mobile, occupation); guardian if different; address (current); source; age check result (Eligible, Below minimum, Above usual age); age relaxation requested (flag + reason); quota (General, Management, RTE); registration fee (amount, mode UPI / Cash / Card, reference, receipt no.); timeline. Optional extras switched on per branch in Admission settings (user answer 3): category, religion, mother tongue, nationality, CWSN type, BPL, medical alert, Aadhaar (consent), APAAR (consent). Core fields are fixed.

### Admission workflow
| Entity | Fields |
|---|---|
| Application stage | Registered, Documents verified, Interaction, Awaiting Principal, Awaiting Trustee (management quota), Offer sent, Waitlisted, Admitted, Rejected, Withdrawn, Expired |
| Application document | type, mandatory, status Missing / Uploaded / Verified / Rejected, file (JPG PNG PDF, 5 MB), verified by and on, rejection reason |
| Interaction | date, time, mode, result, remarks, recorded by (Coordinator) |
| Decision | by, date, note (needed for Reject and out-of-order waitlist offer) |
| Waitlist | class, position (renumbered), added on, reason |
| Offer | sent on, valid until (1 to 60 days, default 7), amount, letter PDF (English or Gujarati), payment link, status Active / Accepted / Expired / Withdrawn, extended by |
| Admission fee | amount per fee structure or advance, mode, reference |
| Confirmation result | student id, admission number, family id, enrolment (year, class, division, roll no.) |
| RTE import | file, round, imported by, date, rows added, rows skipped (kept for audit) |
| Admission settings | year admitting for, open or closed, age cut-off date, minimum age per class, registration fee, offer validity days, class from which interaction is allowed, RTE entry class and percent (0 to 100, rounded down), management quota limit per class, document checklist per class (mandatory flag), extra form fields, visit slot limit, escalation days (default 3) |

## 4. Statuses and rules (SRS)
- Admissions are for one academic year per branch at a time (BR-14-01). Age cut-off and minimum ages come from the board or state pack and are configurable; default class number + 5 years (BR-14-02).
- Open enquiry always has next follow-up; lost always has reason (BR-14-03). Stage Registered only by a completed registration (BR-14-04).
- Below minimum age: only with age relaxation request at the desk (BR-14-05); Principal decides in phase 15 (BR-15-07).
- No admission number at registration or offer; only at confirmation (BR-14-06, BR-15-01).
- RTE: no registration fee, admission fee or tuition (BR-14-07, BR-15-03); no test or interaction (BR-15-02); reserved seats cannot be offered to others while the season is open (BR-15-06).
- Offer holds a seat for validity days and is released automatically at expiry (BR-15-04). Only the Principal decides; management quota also needs a Trustee after the Principal (BR-15-05, FR-15-07).
- One open application per child (same first name and date of birth) per branch and year (BR-15-08); open enquiry duplicate = same first name + mobile (FR-14-13).
- Rejected and withdrawn applications are kept (BR-15-09). Confirmation is all or nothing (BR-15-10, FR-15-12).
- Registration fee receipts are never edited or deleted, only cancelled with approval (BR-14-09).
- Approval is blocked when no seat is available, except RTE within reserved seats (FR-15-08).
- Seat availability = capacity minus continuing students, new admitted, offers held and unfilled RTE reserved seats (FR-15-02).
- Waitlist: by position; the Principal may offer to another child with a written note (user answer 2; SRS valid rule "out-of-order waitlist offers need a note").

## 5. Downstream
| Consumer | Uses | Flow / phase |
|---|---|---|
| Student records | New student, family, guardians, enrolment, documents copied | 9 (P12) |
| Fee structure, collection | Admission fee, registration fee list, advance, concessions, RTE fee waiver | 11, 12 (P17 to P22) |
| Divisions and roll numbers | New student placed in division | 9 (P13) |
| Reports | Source report, pipeline, seat fill, RTE report | P61 to P64 |
| Parent app | Registration, document upload, offer, payment | apps |
| ID cards and certificates | Admission data | flow 10b, **out of scope for now** (user, 2026-10-18) |
| Notifications | Templates per stage | P25 |
| UDISE+ | RTE flag, category | P61 |

## 6. Documents checklist
Per class, per branch, built from class, previous school and RTE tag (FR-15-03): birth certificate, previous school TC (if previous school), report card, address proof, category certificate (if category), income certificate (RTE), Aadhaar (only if consent), photo. Format JPG, PNG, PDF; 5 MB; verified by Administrative Officer against the original; any rejection has a reason. Mandatory flag per document per class is set in Admission settings.

## 7. Notifications (SRS)
Enquiry created (prospectus link); New online enquiry (Counsellor); Follow-ups due; Visit booked and reminder; Registration done; Online registration payment pending; Enquiry reassigned; Documents missing after 3 days; Interaction scheduled; Sent to Principal; Management quota request; Offer sent; Offer expiring in 2 days; Waitlisted; Rejected; Admission confirmed; Seat free with waitlist.

## 8. Legal and compliance (India)
- RTE Act 2009: 25 percent of entry class seats for weaker sections and disadvantaged groups; no screening; free education (s.12, s.13). Gujarat portal list imported (format open).
- DPDP Act 2023: consent line on public form, no tracking tools (BR-14-08); minors' data needs parent consent.
- Admission number only at confirmation; records kept (rejected and withdrawn not deleted).
- Fee receipts immutable (BR-14-09).

## 9. Edge cases
Duplicate enquiry or application; parent with several children; child below minimum age; division full at confirmation; offer expires while parent pays; payment fails; parent withdraws after payment (refund policy open, not in this release); RTE duplicate rows skipped; seat freed with empty waitlist; counsellor absent (reassign); admissions closed (public link shows closed message).

## 10. Decisions (user answers 2026-10-10)
1. Scope: phases 14 and 15 only; ID cards and certificates next flow.
2. Waitlist: offered by position; Principal may offer another child with a reason note.
3. Registration form: fixed core fields plus optional extras switched on per branch in Admission settings.
4. RTE import: Excel or CSV with column mapping, several rounds, source file kept.

## 11. Open, non-blocking (not assumed; shown as configurable or not in this release)
- Exact Gujarat age rules (cut-off, minimum age): configurable fields, no default stated as fact.
- Age relaxation limit: policy, free text on request.
- Refund after admission fee and registration fee: Trust policy, not in this release.
- Part payment of admission fee to hold a seat: not in this release.
- Entrance test for class 9 and 11 and stream choice: not in this release.
- Unfilled RTE seats released to general after last round: Principal action noted, rule open.
- Digital acceptance of school rules with the offer: not in this release.
- Prospectus content and public admission page: link only.

## 12. Screens (docs 1 to 20)
Staff web: 1 Enquiries board, 2 Add enquiry, 3 Enquiry detail, 4 Book campus visit, 5 Share enquiry link and QR, 6 Follow-ups, 7 Registration form (desk), 8 Registration fees, 9 Applications pipeline, 10 Application detail, 11 Principal decision, 12 Offer letter, 13 Confirm admission, 14 Waitlist, 15 Import RTE list, 16 Admission settings.
Parent (mobile web 390 x 844): 17 Public enquiry form, 18 Online registration and payment, 19 Document upload, 20 Offer and payment.

## 13. Build decisions and open questions (build started 2026-10-18)
Decisions taken while building. Each is provisional until the design partner or the user says otherwise. Anything the brief did not decide is marked QUESTION and built with the stated default.

| # | Decision (built) |
|---|---|
| D1 | **Who may do what** (code: `admissionAccess` in `src/mock/admissionService.ts`). Receptionist: add enquiries and notes, change the stage, book visits, view the board. Admission Counsellor: all enquiry actions, register a child, record the registration fee, upload papers on behalf of a parent, schedule an interaction; cannot verify papers. Administrative Officer: all desk actions, share link, verify or reject papers, send to Principal, withdraw, send offer, confirm admission, reassign owners, import RTE, Admission settings. Principal: everything of the Administrative Officer plus decide (approve, waitlist, reject), approve age relaxation, extend an offer, offer a waitlist seat, approve a receipt cancellation. Coordinator: view applications and record the interaction result for the classes of the leader scope. Trustee Owner or Approver: decide a management quota admission after the Principal; every trustee views. Accountant: view fees, applications and offers, record the admission fee, approve a receipt cancellation. Vice Principal: view. Everyone else: no access. |
| D2 | **Year admitted for.** Admission settings choose the academic year: the Upcoming year (default) or the Current one. Seats are counted from that year's classes and divisions. Demo School Bopal admits for the Upcoming year 2027-28; the seed copies the 2026-27 classes and divisions into it (capacity kept, nobody placed yet). A school with no classes in that year shows "No classes in <year> yet" with a link to Classes and divisions. |
| D3 | **Seats** (`seatsOf`, `seatsFree`): capacity minus continuing students (promoted from the class below, plus detained students of the class) minus admitted minus offers held minus unfilled RTE reserved seats. RTE seats = RTE percent of the capacity of the RTE entry class, rounded down; RTE applicants use only those seats. Approve is blocked at 0 free seats, except an RTE applicant inside the reserved seats. A management quota application is also limited by the class limit in settings when one is set. |
| D4 | **Parent pages have no login.** The four parent screens (public enquiry, online registration, documents, offer) are open routes under `/admission/...`; the registration, documents and offer links carry the application token. The enquiry form confirms the mobile with a 6-digit code sent to the message outbox. |
| D5 | **Payment** has no gateway until the fee module (Flow 12): the parent pages show a simulated Pay button that records mode UPI with a generated reference; "Fail next request" in the dev panel shows the Payment failed state. The desk records mode and reference by hand. Receipts are numbered REG/YY/NNNN per school and are never edited or deleted. |
| D6 | **Admission number only at confirmation** (`nextAdmissionNo`, Flow 9). Confirm admission creates the student, family (joined by guardian mobile), enrolment in the admitted year with the chosen division and a roll number at the end of the list, and copies the verified papers, in one step or not at all. A student admitted into an Upcoming year appears in the Students list under that year with a "Joins 2027-28" badge. |
| D7 | **Offers expire by themselves.** An offer is valid until the end of its last day; the first read after that sets the application to Expired, releases the seat, and shows "A seat is free" on the Waitlist when someone is waiting. |
| D8 | **Notifications** of section 7 are written to the message outbox when they go to a phone number; staff notifications ("App") have no inbox yet, so only the security event log shows them. |
| D9 | **Routes.** Staff: `/schools/:schoolId/admissions/enquiries`, `/enquiries/:enquiryId`, `/follow-ups`, `/register`, `/applications`, `/applications/:applicationId`, `/waitlist`, `/fees`, `/rte-import`, `/settings`; menu redirects `/school/enquiries|follow-ups|applications|waitlist|registration-fees|admission-settings`. Parent: `/admission/:schoolCode`, `/admission/register/:token`, `/admission/documents/:token`, `/admission/offer/:token`. |

QUESTIONs (defaults built, none blocks):
- Q1 Who approves a receipt cancellation: built as a request by the Administrative Officer, approved by the Accountant or the Principal, never the maker.
- Q2 Whether the Principal may also do the desk work (register, verify papers): built yes.
- Q3 The QR code on the share screen: no library is added; see the screen doc note.
- Q4 Pre-primary schools: RTE entry class is a setting; Bopal is seeded with Nursery at 25 percent.
- QC1 Mobile numbers on the enquiry board and detail are shown in full to everyone who can open the board (the Receptionist is the first caller). Masking is a setting if the school wants it (SRS: Receptionist none).
- QC2 A Lost enquiry is final: it is read only, and if the parent comes back the desk adds a new enquiry. The duplicate check ignores Lost enquiries.
- QC3 The board shows the enquiries of the admitting year only (plus enquiries not tied to a year). Changing the year in Admission settings changes the board.
- QC4 RTE list rows without a gender are added as Other (the list always has name and date of birth, but gender is not in every state file). Change if the state file always has gender.
- QC5 Public form language: only English text exists, so the Gujarati and Hindi choices are shown as not ready (disabled) with a helper line. Translations come with the copy review.
- QC6 QR code on the share screen: built without a library (`src/lib/qr.ts`, byte mode, level L, versions 1 to 6, up to 134 bytes). Unit tests check the format bits and Reed-Solomon codewords against the published reference values and decode the matrix again. It has NOT been scanned with a real phone yet: scan the first one before printing a hoarding. Download QR saves an SVG (dark on white, quiet zone included, readable in Light and Dark). A link longer than 134 bytes shows the link without a QR.
- QC7 "Referred by" is required when the source is Parent referral (desk and public form).
- QC8 Follow-ups page: the Principal and the Administrative Officer see every owner and can reassign; a Counsellor or Receptionist sees their own enquiries and Reassign is disabled with the reason; view-only roles (for example a Trustee with View only) see all owners read only. A Counsellor may choose the owner when adding an enquiry; a Receptionist is always the owner of what they add.
- QD1 Parent registration link: the page `/admission/register/<enquiry id>` is the link (the enquiry id is the token, the application token works after registration). The enquiry detail has a "Send registration link" button (added by the lead after the build: `POST /schools/:id/admissions/enquiries/:eid/registration-link`, same people who can register, open enquiries only; sends WhatsApp and SMS and writes a line in the follow-up log). After registration the same link says "already registered" and points to the documents page.
- QD2 Admission fee amount: no fee structure exists before Flow 12, so the offer amount is typed by the Principal and starts at Rs 10,000 (`DEFAULT_ADVANCE`), 0 to 5,00,000, and always 0 for RTE. The screen 12 rule "Amount disabled when a fee structure exists" is therefore not active yet.
- QD3 No maker and checker between sending and deciding: a Principal who registered or verified a child can also decide that child (consistent with Q2). A Trustee decision on a management quota child is always a second person.
- QD4 Seat count correction: the foundation formula counted a seat filled by an RTE child as still free for the other children. Built: RTE children who are admitted or hold an offer also reduce the free seats (Bopal Nursery: 25 seats, 6 RTE reserved, 2 RTE children placed, so 19 free). D3 stands otherwise.
- QD5 Waitlist order: position 1 is the child waitlisted first. Positions are counted per class and per pool: RTE children wait for the reserved seats and are numbered apart from the others, and the table lists the others first. A position renumbers when a child leaves, withdraws or is offered a seat.
- QD6 Payment failed on the parent registration page: "Payment failed. Your details are saved. Try again." is shown on the page and nothing is saved on the server (no application, no receipt, no reminder message yet). The "reminder sent" of screen 18 needs a scheduled job and is not built.
- QD7 Gujarati offer letter: the Gujarati wording in `src/features/admissions/parts/offerLetter.ts` is a draft written for the preview; the school's own translator should approve it (partner list). The message to the parent is sent in English whatever the letter language.
- QD8 Papers: the mock keeps the file name and size only (no file is stored). Verified papers are copied to the student's papers by name (category certificate becomes the caste certificate). A parent upload on a verified or locked paper is refused with the reason.
- QD9 Admission into an Upcoming year does not change `school.counts.students` (billing and school cards read the Current year); only the division count `enrolled` of the Upcoming year is set. Roll numbers are the next number in the division.

## 14. API contract (mock mirrors REST; `VITE_API_MODE=http` stays possible)
Written by the two builders while building: **14C Enquiries, follow-ups, visits, share link, registration fees, RTE import, admission settings, public enquiry form** and **14D Registration, applications, documents, interaction, decision, offer, confirm admission, waitlist, parent pages**. Each paragraph names method, path, body, result and error codes, copied from the handlers (never from memory).

### 14C Enquiries, fees, RTE import, settings
Staff paths are under `/schools/:id/admissions` (`:id` = school id). Access is `admissionAccess` (decision D1). Every staff route can answer `404 NOT_FOUND` (school or record not in the caller's workspace), `403 NOT_ALLOWED` (role has no right; Trustee view-only gets `403 READ_ONLY`) and the school locks `403 SCHOOL_ARCHIVED`, `SCHOOL_SUSPENDED`, `PAYMENT_NEEDED` on every change. A validation failure is `400 VALIDATION_ERROR` with `fields`. DTOs: `src/api/dto/enquiries.ts`; schemas: `src/lib/validationEnquiries.ts`; helpers: `src/mock/enquiryService.ts`, `src/domain/enquiries.ts`.

**Board and add**
- `GET /enquiries?q=&classKey=&ownerId=&source=&due=1` (view) gives `EnquiryBoardDto`: the enquiries of the admitting year (cards with `due` = overdue, today, later or none, and `overdueDays`), `stageCounts` (after filters), `dueCount` and `total` (whole season), the top 4 `sources`, filter `options`, `canChooseOwner`, `selfStaffId`, `open` (admissions open), `can.add`, `can.share`, `readOnlyReason`. Search needs 2 letters; a mobile search needs 3 digits. Reading also writes the daily escalation notice (below).
- `POST /enquiries` (enquiry right) body `AddEnquiryRequest`: `firstName`, `lastName`, `parentName` (letters, required), `mobile` (10 digits starting 6 to 9; `+91` and spaces are removed), `channel` (Walk-in or Phone from the desk), `source` (list), `referredBy` (required for Parent referral), `nextFollowUp` (today or later), optional `gender`, `dob` (not in the future), `classKey` (a class the school teaches), `note`, `ownerStaffId`. A Receptionist's owner is always themselves; a Counsellor, the Administrative Officer and the Principal may pick any desk person. Result `{ enquiryId, number, message }` ("Enquiry added. Prospectus link sent to the parent on WhatsApp."); the parent gets the link on WhatsApp and SMS. Errors: `409 DUPLICATE_ENQUIRY` (same first name and mobile, still open; `details.enquiryId`, `details.number`), `400 NO_OWNER`, field errors `mobile`, `nextFollowUp` ("Set the next follow-up", "The next follow-up cannot be in the past"), `classKey`, `ownerStaffId`, `referredBy`.

**Detail, follow-up, lost**
- `GET /enquiries/:eid` (view) gives `EnquiryDetailDto`: details, `followUps` (newest first), `visits`, `application` (link once registered), `registerPath` (`/schools/:id/admissions/register?enquiry=<id>`, null when Registered or Lost), `registerReason`, `owners`, `hosts`, `slotLimit`, `can.edit|register|reassign`.
- `POST /enquiries/:eid/follow-ups` (enquiry right) body `{ note, stage?, nextFollowUp }` gives `{ enquiry, message: "Follow-up saved" }`. `stage` may be New, Contacted, Visit scheduled or Visited. Errors: `400 ENQUIRY_CLOSED` (Lost or Registered), field `nextFollowUp`, field `stage` ("Set by registration" for Registered, "Use Mark lost and give a reason" for Lost), `note` ("Required").
- `POST /enquiries/:eid/lost` (enquiry right) body `{ reason, note? }` (reason from `LOST_REASONS`; Other needs a note). Sets Lost, clears the next follow-up, cancels a booked visit. Result `{ enquiry, message }`. Errors: `ENQUIRY_CLOSED`, field `reason` ("Pick a reason for losing this enquiry"), field `note`.

**Campus visits**
- `GET /visit-slots?date=yyyy-mm-dd` (view) gives `{ date, working, reason, limit, slots: [{ slot, label, booked, left, full }] }`. A day is working by the calendar of the admitting year (its working days, Saturday rule and the holidays of the school's years); a school with no year uses its weekly working days.
- `POST /enquiries/:eid/visits` (enquiry right) body `{ date, slot, hostStaffId, note?, confirmOverLimit? }` gives `{ enquiry, message: "Visit booked for <date> at <time>." }`. Stage becomes Visit scheduled; the next follow-up is set to the visit day when later; the parent gets WhatsApp and SMS. Errors: `400 NOT_A_WORKING_DAY` (field `date`), `400 VISIT_EXISTS` (one booked visit at a time), `409 SLOT_FULL` (`details.booked`, `details.limit`; sent again with `confirmOverLimit: true` it books), `ENQUIRY_CLOSED`, fields `slot`, `hostStaffId`, `date` (not in the past).
- `PATCH /enquiries/:eid/visits/:vid` body `{ status: "visited" | "no_show" | "cancelled" }` gives `{ enquiry, message }`. Visited moves the enquiry to Visited; No show or Cancelled moves Visit scheduled back to Contacted; the next follow-up stays valid (kept when in the future, else tomorrow). Error `400 VISIT_DONE` when the visit is no longer booked; `404` for an unknown visit.

**Follow-ups and reassign**
- `GET /follow-ups` (view) gives `FollowUpsDto`: `groups` by owner of open enquiries whose follow-up is today or late, `counts { dueToday, overdue, overdueMore }`, `escalationDays`, `scope` (`all` for the Principal, Administrative Officer and view-only roles; `own` for people who work the desk), `owners`, `can.reassign`, `reassignReason`. When some follow-ups are late by more than the escalation days, one security event `enquiry_followups_escalated` per school per day is written (the daily notice to the Administrative Officer and the Principal).
- `POST /follow-ups/reassign` (reassign right: Administrative Officer, Principal) body `{ enquiryIds[], ownerStaffId }` gives `{ moved, message: "<n> enquiries assigned to <name>." }`; one event `enquiry_reassigned` for the new owner. Errors: `403 NOT_ALLOWED` with the sentence about the Administrative Officer and the Principal, `400 ENQUIRY_CLOSED`, `404`, fields `enquiryIds`, `ownerStaffId`.

**Share link**
- `GET /share-link?tag=` (view) gives `{ schoolName, schoolCode, path: "/admission/BOP[?tag=x]", tag, open, can.share, readOnlyReason }`. A tag has letters, digits and dashes only (field `tag`: "Use letters, digits and dashes only"). Copy and Download QR are never disabled; only the tag field and the status line depend on the response.

**Registration fees** (fee access: Counsellor, Administrative Officer, Principal, Accountant, Trustees)
- `GET /fees` gives `FeesDto`: counters `today`, `season`, `cash`, `upiCard` (amount and count; cancelled receipts left out), `rows` (receipt number, application, amount, mode, reference, collected by, time, status, `canRequest`, `canDecide`, `decideReason`, `cancel`), `pendingCancellations`, `can`, `requestReason`. RTE applicants have no fee and are not listed. Role without fee access: `403 NOT_ALLOWED`.
- `POST /fees/:aid/cancel-request` (Administrative Officer, Principal) body `{ reason }` (5 to 200 characters) gives the `FeeRowDto`; status becomes `cancel_requested`. Errors: `ALREADY_REQUESTED`, `ALREADY_CANCELLED`, field `reason`, `NOT_ALLOWED` (Counsellor: "Only the Administrative Officer and the Principal can ask to cancel a receipt.").
- `POST /fees/:aid/cancel-decision` (Accountant, Principal) body `{ approve, note? }` gives the `FeeRowDto`; approve sets `cancelled`, refuse puts it back to `received`. The receipt number stays on the application. Errors: `403 MAKER_CANNOT_DECIDE` (the person who asked cannot decide), `400 NOT_REQUESTED`, `NOT_ALLOWED`. Decision Q1.

**RTE import** (Administrative Officer; the file is read in the browser and its rows are sent)
- `GET /rte-import` (view) gives `RteImportStateDto`: RTE entry `rteClass`, `seats { reserved, taken, left }`, `history` (round, file name, rows, added, skipped, by, when), `nextRound`, `can.import`, `reason` (year not chosen, RTE class not set, no classes in the year, no reserved seats, or the role/school lock).
- `POST /rte-import/check` body `{ fileName (.xlsx or .csv), round (1 to 9), headers[], rows[][], mapping { fieldKey: columnIndex | null } }` gives `RteCheckDto`: `summary { toAdd, duplicates, errors, total, seatsLeft }`, `missing` (required fields without a column), `rows[]` with `status` ok, duplicate or error and `message`. Row rules: child name and date of birth (dd/mm/yyyy, yyyy-mm-dd, not in the future); gender Male, Female or Other; mobile valid; duplicate = same first name and date of birth earlier in the file or an open application; ok rows beyond the free RTE seats are errors "No RTE seat left". Nothing is saved. Errors: `403 IMPORT_NOT_POSSIBLE` (reason as above), `400 NO_ROWS`, `TOO_MANY_ROWS` (over 500), `FILE_TYPE`, `COLUMN_USED`, `COLUMN_UNKNOWN`, `FIELD_UNKNOWN`.
- `POST /rte-import` same body gives `{ importId, added, skipped, message: "<n> applications added. <m> skipped." }`. Creates one application per clean row (quota RTE, stage Registered, no registration fee, source "RTE allotment list", `rteImportId`) and one `rteImports` record with the file name. All or nothing. Errors: `400 MAPPING_INCOMPLETE`, `400 IMPORT_HAS_ERRORS` (nothing saved), `400 NOTHING_TO_ADD` (every row a duplicate), plus the check errors. A row without gender is added as Other (QC4).

**Admission settings**
- `GET /settings` (view) gives `AdmissionSettingsDto`: `values` (the settings record), `years` (Current and Upcoming), `classes` (seats of each class in the chosen year), `applicationsExist`, `yearLockedReason`, `saved` (false until first saved; defaults are shown), `updatedBy`, `updatedAt`, `docTypes`, `can.edit`, `readOnlyReason`.
- `PUT /settings` (Administrative Officer, Principal) body = `values`. Rules: `yearId` required ("Choose the academic year you are admitting for"); `offerDays` whole 1 to 60; `rtePercent` 0 to 100 (seats are rounded down); `registrationFee` whole rupees 0 to 1,00,000; `visitSlotLimit` 1 to 50; `escalationDays` 1 to 30; minimum ages whole 1 to 18; classes must be taught by the school; a document appears once. Errors: `400 YEAR_LOCKED` (applications exist, field `yearId`), `400 NO_CLASSES` (opening admissions for a year with no classes, field `open`), `CLASS_UNKNOWN`, `DOC_DUPLICATE`, field errors per value. Result is the new `AdmissionSettingsDto`.

**Public enquiry form** (no session; paths under `/public/admission/:code`, `:code` = school code, any case)
- `GET /public/admission/:code` gives `{ schoolName, schoolCode, open, classes, sources, prospectusPath }`. `404 NOT_FOUND` when the school is unknown, archived or suspended.
- `POST /public/admission/:code/otp` body `PublicOtpRequest` (`firstName`, `lastName`, `classKey`, `parentName`, `mobile`, `source`, `consent: true`, optional `dob`, `referredBy`, `tag`) checks the form and sends a 6-digit code by SMS: `{ challengeId, maskedMobile, expiresInSec, resendAfterSec }`. Errors: `403 ADMISSIONS_CLOSED` ("Admissions are closed."), field errors (`consent`: "Tick this to continue"), `423 OTP_BLOCKED`, `429 TOO_MANY_REQUESTS` (5 codes an hour per mobile).
- `POST /public/admission/:code/otp/resend` body `{ challengeId }` gives a new `PublicOtpDto`; `429 RESEND_TOO_SOON` inside 30 seconds, `400 CHALLENGE_NOT_FOUND`.
- `POST /public/admission/:code/enquiries` body = the form plus `{ challengeId, otp }` gives `{ message: "Thank you. The school will call you.", prospectusPath }`. Creates the enquiry (channel Website, or QR when a valid `tag` is sent and `linkTag` is kept; owner = first active Admission Counsellor, else Administrative Officer; next follow-up tomorrow; consent kept), sends the link to the parent on WhatsApp and SMS and writes the event `new_online_enquiry` for the owner. Sending the same child and mobile again adds a line to the open enquiry instead of a second one. Errors: `400 OTP_INVALID` (`details.triesLeft`), `OTP_EXPIRED`, `423 OTP_BLOCKED` (5 wrong tries, 15 minutes), `400 CHALLENGE_NOT_FOUND`, `400 CHALLENGE_MOBILE`, `403 ADMISSIONS_CLOSED`, `400 NO_OWNER`.

### 14D Applications, offers, admission, waitlist, parent pages
Code: `src/mock/handlers/applications.ts`, `applicationsWaitlist.ts`, `applicationsPublic.ts`, helpers `src/mock/applicationService.ts`; DTOs `src/api/dto/admissions.ts`; client `src/api/endpoints/admissions.ts`; rules shared with the forms `src/lib/validationAdmissions.ts`. All staff paths start with `/schools/:id/admissions`. Every staff call can also fail with `403 NOT_ALLOWED` (role), `403 READ_ONLY` (View only trustee), `SCHOOL_ARCHIVED` or `SCHOOL_SUSPENDED` (frozen school) and `400 VALIDATION_ERROR` with `fields` (dotted names such as `father.name`, `fee.reference`, `extras.category`). Dates are `yyyy-mm-dd`; money is whole rupees. Every read first lets expired offers go (D7).

**Seats and registration**
- `GET /seats` gives `SeatsDto`: the admitting `year`, `open`, `noClasses`, one row per class (`capacity`, `continuing`, `admitted`, `offersHeld`, `rteReserved`, `rteReservedFree`, `free`, `managementLimit`, `managementTaken`, `open`, `waitlisted`), `rteClass`, `can { register, importRte }`, `readOnlyReason`. Free seats = capacity minus continuing minus admitted minus offers held (RTE offers included) minus the reserved RTE seats not yet filled. Needs the view right (`403 NOT_ALLOWED` for a teacher).
- `GET /register/options?enquiry=<id>` gives `RegistrationOptionsDto`: classes with `minAge`, `medium`, `free`; `cutoffDate`, `registrationFee`, `extras` (the fields Admission settings switched on), `rteClass`, `sources`, `prefill` (from the enquiry), `existing` (an open application of that enquiry), `can.register`, `readOnlyReason`.
- `GET /register/check?firstName&dob&classKey` gives `{ duplicate: {id, number, name} | null, age: AgeCheckDto | null }` while the person types. `age.line` is "Age on 31 Mar 2027 is 4 y 7 m"; `age.belowMessage` is "Age on <date> is <y m>; <class> needs <n>+. Choose another class or tick age relaxation." when below the minimum.
- `POST /applications` body `RegisterRequest` (`enquiryId?`, `firstName`, `middleName?`, `lastName`, `gender`, `dob`, `classKey`, `previousSchool? {name, tcNo?}`, `father?`, `mother?`, `guardian?` (name and mobile each), `address {line1, area?, city, state, pin}`, `source?`, `extras?`, `extrasConsent?`, `quota`, `ageRelaxationReason?`, `fee? {mode: UPI|Cash|Card, reference?}`) gives `{ id, number, name, receiptNo, feeAmount, quota }`. Creates the application (number `APP/YY/NNNN`), the papers the class needs (settings), the registration fee with receipt `REG/YY/NNNN` (status received; none for RTE or when the school has no fee) and a WhatsApp message with the number, receipt and documents link. The enquiry becomes Registered, its application is set, its next follow-up is cleared and a follow-up line is added. Errors: `409 DUPLICATE_APPLICATION` ("An open application for <child> already exists."), `400 AGE_BELOW_MINIMUM` (field `ageRelaxationReason`; a reason of at least 5 characters sends the request to the Principal), `400 CLASS_NOT_OPEN`, `400 NO_YEAR`, `400 GENDER_NOT_ALLOWED`, `400 RTE_NOT_SET`, `400 RTE_CLASS` (RTE only in the entry class), `400 FEE_NEEDED`, `400 REFERENCE_NEEDED` (UPI and Card), `400 CONSENT_NEEDED` (category, religion, Aadhaar or APAAR given without consent; Aadhaar is kept as its last 4 digits only).

**List and detail**
- `GET /applications?tab&classKey&quota&q&page&pageSize` (tab: `all` = open stages, a stage, or `closed` = rejected, withdrawn and expired; page size 25, at most 100) gives `ApplicationListDto`: `seats`, `counts` per tab, `items` (`stage`, `stageLabel`, `nextStep`, `ageFlag`, `ageDays`, `noSeat`, `closedReason`, `offerDaysLeft`), `total`, `can`, `importReason`, `readOnlyReason`, `noClasses`.
- `GET /applications/:aid` gives `ApplicationDto`: child, `age`, `ageRelaxation`, parents, `address`, `extras`, `fee`, `documents` (each with `canUpload`, `canVerify`, `canReject`), `docsSummary`, `interaction`, `decisions`, `waitlist`, `offer`, `admission`, `timeline` (newest first), `seat`, `noSeat`, `nextStep`, `decision` panel (`canDecide`, `stepFor`, `approveBlockedReason`, `relaxationPending`, `defaults`), `confirm` preview (next admission number, divisions with seats left, family result, papers to copy, `feeRequired`, `reason`), `links { documents, offer }`, `can`, `reasons`, `readOnlyReason`. `404 NOT_FOUND` for another school's application.

**Papers, interaction, sending**
- `POST /applications/:aid/documents/:did/upload` body `{ fileName, size }` (PDF, JPG or PNG up to 5 MB; the mock stores the name only). Counsellor, Administrative Officer, Principal. Errors: `400 FILE_NOT_ALLOWED` (field `file`), `409 DOC_VERIFIED`, `409 DOCUMENTS_LOCKED` (once with the Principal), `409 APPLICATION_CLOSED`.
- `POST .../documents/:did/verify` (no body) and `POST .../documents/:did/reject` body `{ reason }` (5 to 300 characters): Administrative Officer and Principal only. Errors: `409 DOC_NOT_UPLOADED`, `409 DOCUMENTS_LOCKED`, `409 APPLICATION_CLOSED`. All required papers verified moves Registered to Documents verified; a rejection moves it back.
- `PUT .../interaction` body `{ date, time (HH:mm), mode: In person|Phone|Video }` (not in the past): Counsellor, Administrative Officer, Principal. `409 NO_INTERACTION` (RTE, or a class below the setting), `409 INTERACTION_DONE`. `POST .../interaction/result` body `{ result: Suitable|Not suitable|Needs another round, remarks? }`: Administrative Officer, Principal, and a Coordinator for their own classes. `409 NOT_SCHEDULED`. "Needs another round" allows a new schedule.
- `POST .../send-to-principal` (Administrative Officer, Principal): `409 DOCS_NOT_VERIFIED` ("Verify every mandatory paper first."), `409 INTERACTION_NEEDED` ("Record the interaction result first."). Stage becomes Awaiting Principal.
- `POST .../withdraw` body `{ reason }`: keeps the record (Closed tab), releases a held seat, renumbers the waitlist. `409 APPLICATION_CLOSED` for rejected, withdrawn, expired or admitted.

**Decision and offer**
- `POST .../decision` body `{ kind: approve|waitlist|reject, note?, offer? {days 1 to 60, amount 0 to 5,00,000, language English|Gujarati}, relaxation?: granted|refused }` gives `ApplicationDto`. The Principal decides Awaiting Principal; a Trustee (Owner or Approver) decides Awaiting Trustee (management quota; Approve then needs no body, the terms the Principal set are used; waitlist is not offered to the Trustee). Approve sends the offer (validity runs to the end of the last day; amount 0 and no payment for RTE) and holds the seat; a management quota application goes to Awaiting Trustee ("Approved by the Principal. Sent to Trustee for approval."). Waitlist and Reject need a `note` of at least 5 characters. Errors: `403 NOT_ALLOWED`, `409 NOT_AWAITING`, `400 NOTE_NEEDED` (field `note`), `400 RELAXATION_PENDING` (field `relaxation`; Approve needs `granted`), `409 NO_SEAT` ("No seat in <class>", "No reserved RTE seat is free in <class>.", or the management limit message).
- `POST .../offer/extend` body `{ days }` (Principal): extends an active offer, or restores an expired one while a seat is free. `409 NO_OFFER`, `409 NO_SEAT` ("The offer cannot be extended. No seat in <class>").
- `POST .../offer/payment` body `{ mode, reference?, date? }` (Accountant, Administrative Officer, Principal): records the admission fee paid at the desk. `409 NO_OFFER`, `409 ALREADY_PAID`, `409 NO_FEE` (RTE), `400 REFERENCE_NEEDED` (field `reference`; every mode except Cash).
- Offers expire by themselves (D7): Expired, seat released, parent told, event `offer_expired`. Two days before the end the parent gets one reminder.

**Confirm admission**
- `POST .../confirm` body `{ divisionId, fee? {mode, reference?, date?} }` (Administrative Officer, Principal) gives `{ studentId, admissionNo, name, classLabel, divisionLabel, roll, familyId, linkedFamily, documentsCopied }`. Creates the student in the admitting year (Current or Upcoming), the family (joined by guardian mobile), the enrolment with the next roll number, the consents and the copies of verified papers, sets the division count, writes `application.admission`, marks the offer accepted and the stage Admitted, and tells the parent. All or nothing: any failure leaves nothing behind. The enquiry stays Registered. Errors: `409 NOT_OFFERED`, `409 DIVISION_FULL` (field `divisionId`), `400 VALIDATION_ERROR` (division of another class or year), `409 STUDENT_EXISTS` (same name and date of birth already in the school), `400 FEE_NEEDED` (field `fee.mode`) and `400 REFERENCE_NEEDED` (field `fee.reference`) when the fee was not paid online and the child is not RTE, `400 GENDER_NOT_ALLOWED` (single-gender school), `400 NO_GUARDIAN`.

**Waitlist**
- `GET /waitlist?classKey=` gives `WaitlistDto`: `classes` that have waiting children (`waiting`, `free`, `seatFree`), the chosen `classKey` (default: a class with a free seat), `items` (position = order of `since`, per class and pool), `defaults` for the offer, `can.offer`, `readOnlyReason`.
- `POST /applications/:aid/waitlist-offer` body `{ days, amount, language, note? }` (Principal): offers the freed seat. A child not at position 1 needs a `note` (`400 NOTE_NEEDED`, "Write why this child is offered before position 1."), kept as an out-of-order decision and in the event log. A management quota child goes to Awaiting Trustee. `409 NOT_WAITLISTED`, `409 NO_SEAT`.

**Parent pages** (no login; the token is the key; a wrong token is `404 LINK_INVALID`, "This link is not valid. Ask the school for a new link.")
- `GET /public/admission/applications/:token` gives `PublicApplicationDto` (school, child, class, papers with the school reason for a rejected one, `documentsLeft`, `uploadOpen`, `offer` with `daysLeft`, `expired`, `free`, `paid`, `statusText`). `POST /public/admission/applications/:token/documents/:did` body `{ fileName, size }` gives the same DTO; errors as the staff upload (`FILE_NOT_ALLOWED`, `DOC_VERIFIED`, `APPLICATION_CLOSED`) and `403 SCHOOL_FROZEN`.
- `POST /public/admission/applications/:token/pay` (no body) gives `{ reference, amount }` and records a simulated UPI payment (D5). Errors: `409 OFFER_EXPIRED` ("This offer has expired. Contact the school."), `409 ALREADY_PAID`, `409 NO_FEE`, `409 NO_OFFER`, `403 SCHOOL_FROZEN`; the dev panel's "Fail next request" gives the payment-failed state, and the seat stays held until the offer ends.
- `GET /public/admission/register/:token` (the token is the enquiry id, or the application token once registered) gives `PublicRegisterDto`: `state` `form`, `registered` (with `documentsPath`) or `closed`, classes with `minAge`, `fee`, `extras`, `prefill`. `POST .../register/:token/otp` gives an `OtpChallengeDto` (code sent by SMS to the enquiry mobile). `POST .../register/:token` body = the `RegisterRequest` fields except `enquiryId`, `quota`, `fee` and `ageRelaxationReason`, plus `{ challengeId, otp }`, gives `{ number, receiptNo, feeAmount, documentsPath }`; it registers as General quota with the fee paid by a simulated UPI payment. Errors: `400 OTP_INVALID`, `OTP_EXPIRED`, `400 CHALLENGE_NOT_FOUND`, `409 ALREADY_REGISTERED` (`details.documentsPath`), `409 ADMISSIONS_CLOSED`, `403 SCHOOL_FROZEN`, `409 DUPLICATE_APPLICATION`, `400 AGE_BELOW_MINIMUM` ("Please visit the school office"; relaxation is a desk step), and the field errors of the desk form.

**Flow 9 students list.** `GET /schools/:id/students?yearId=` also takes an Upcoming year that has admitted children. The answer gets `years` (the Current year and such Upcoming years) and each row gets `joinsYear` (null for the Current year). For an Upcoming year `can.add` and `can.import` are false with the reason "Students joining <year> are admitted from Admissions. Choose the Current year to add or import students."
