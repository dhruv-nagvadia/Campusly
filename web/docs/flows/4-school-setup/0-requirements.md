# Flow 4: School setup (create school, profile, identifiers, settings, leadership). Requirements brief

Written 2026-10-09 under the working process (docs/rules/6-working-process.md). Status: **BUILT on 2026-10-17** (screens 1 to 14; see sections 13 and 14). **Billing added the same day** (Plan step, Review and pay, screens 15 and 16; see section 15 and `docs/reference/billing-model.md`). The brief was ready with no open questions on 2026-10-09; the points in section 13 are build-time decisions to confirm.
Scope: CLIENT SIDE ONLY (web staff app). SRS Phase 3 (Branches and school profile) and Phase 4 (Branch leadership). Our word for "branch" is **School** (project term, `docs/rules/3`). Source tags: [SRS] = SRS Phase 3/4 (US-03-xx, US-04-xx, BR-03-xx, BR-04-xx). [F3] = flow 3 brief. [USER] = user decision 2026-10-09. [PRODUCT] = our design choice with a stated reason.

## 1. Purpose and roles
The Owner (or Full access trustee) adds each school campus of the Trust, sets its board and class ranges, identifiers, timings and numbering, then names its Principal and academic leaders. After this flow the school exists in status "Setting up" with departments, subjects, academic year start and number series pre-loaded from board packs, so flows 5 to 8 never ask for them again.

| Role | What they can do | Source |
|---|---|---|
| Owner | Everything: create, edit, change identifiers and number formats, mark Live, archive, restore; assign and replace Principal; add and remove leaders | SRS perm |
| Full access trustee | Create and edit schools, mark Live, assign Principal, add and remove leaders; cannot archive or restore | SRS perm |
| Approver, View only | See Schools list, School profile and Leadership of schools they may see; every create and edit control disabled | SRS perm |
| Principal | See own school; edit phone, email, address and timings only; add and remove Vice Principal, Section Head, Coordinator in own school; cannot replace self or change identifiers | US-03-10, US-04-03 |
| Vice Principal, Coordinator | View the leadership directory; work inside own scope | US-04-08 |
| Platform admin | Not in this flow | BR-01-06 |

## 2. Upstream (must exist)
- Trust exists with at least one Owner; Owner signed in (flows 1 to 3).
- No school-count limit: a Trust can add any number of schools. Each school has its own plan and payment (section 15). Only an Owner can pay; a Full access trustee can add a school, which then waits for an Owner to pay.
- Board packs (CBSE, GSEB, ICSE, pre-primary) and the Gujarat state pack are loaded by the platform team (Phase 3 pre). Department template (P5) and subject lists (P8) exist.
- Principal pick needs staff records (P6); until then the Principal is invited as a new person [SRS].

## 3. Already known (prefill, never ask twice)
Trust name, logo, state, default language, time zone, financial year come from the Trust profile [F3]. A new school prefills state and language from the Trust; city and address start empty because a Trust can have schools in several cities. Owner phone and email are not copied.

## 4. Fields collected in this flow
| # | Field | Format | Required | Validation / message | Why we ask | Used later by |
|---|---|---|---|---|---|---|
| 1 | School name | text, 3 to 80 | Yes | "Enter the school name" | Shown to staff, parents, on receipts and certificates | everywhere |
| 2 | Short code | 2 to 4 letters, stored in capitals, unique in the Trust | Yes | "Use 2-4 letters", "Another school uses this code" | Prefix on admission, receipt and employee numbers. Fixed once a number is issued | P12, P19, P6 |
| 3 | City | text | Yes | "Enter the city" | Address block, reports | P12, P61 |
| 4 | Address, district, state, PIN code | text; PIN 6 digits | Optional now, needed before Live | "PIN code must be 6 digits" | Receipts, certificates, UDISE | P19, P41, P61 |
| 5 | Phone, email | 10-digit mobile or landline, email | Optional | format messages | Parents see it; official notices | P29, P43 |
| 6 | School logo | PNG or JPG, 2 MB | Optional | "PNG or JPG, up to 2 MB" | Header, receipts, report cards | P19, P37, P41 |
| 7 | Class ranges (From, To, Board, Medium) | From and To from Nursery, Jr KG, Sr KG, 1 to 12; Board CBSE, GSEB, ICSE, none (pre-primary); Medium English, Gujarati, Hindi | At least one range | "Add at least one class range", "'From' must not be after 'To'", overlap message naming the classes | Loads classes, subjects, periods per week, document language | P7, P8, P9, P12, P15, P16, P36 to P40 |
| 8 | Preset | CBSE Nursery-10, CBSE Nursery-12, GSEB 1-12, CBSE + GSEB on one campus, Pre-school only | Optional start point | | Fills the ranges in one tap | this flow |
| 9 | Management type | Private unaided, Government aided, Minority (unaided) | Yes | pick | Minority schools are exempt from the RTE 25% quota | P14 to P16, P61 |
| 10 | Campus type | Day school, Day boarding, Residential | Yes | pick | Day school: Hostel department loaded but off; others on | P5, P55 |
| 11 | Students | Co-ed, Boys, Girls | Yes | pick | Admission checks, UDISE | P12, P14, P61 |
| 12 | UDISE+ code | 11 digits | Optional while "Setting up"; **required to go Live** [USER Q2] | "UDISE code is 11 digits" | Government reports and certificates | P41, P61 to P64 |
| 13 | Board affiliation number, school code | text, capitals, 1 to 20 | Optional now | free text (formats differ by board; not strictly checked) | Certificates, board exam registration | P36 to P41, P61 |
| 14 | Recognition number, recognition date | text; date not in future | Optional | "Date cannot be in the future" | Transfer certificates, RTE | P41, P61 |
| 15 | Academic year start month | month, default from board standard (April CBSE/ICSE, June GSEB), editable by Owner or Full access [USER Q10] | Yes (prefilled) | pick | Academic year, fee calendar, rollover | P7, P17, P42 |
| 16 | Working days | Mon to Sat ticked by default, at least one | Yes | "Keep at least one day" | Attendance, timetable, holidays | P9, P10, P26 to P28 |
| 17 | School start and end time | HH:MM | Yes (prefilled sample 07:30 to 13:50) | "Must be after start time" | Bell schedule, late marking | P9, P10, P26 |
| 18 | Admission number format and start number | pattern with running number, {YYYY} optional; default `BOP/{YYYY}/0001` [USER Q3] | Yes (prefilled) | "Format needs a running number" | Student admission number; school may continue old numbering | P12, P14 |
| 19 | Receipt prefix and start number | default `SCH-BOP`, per school [USER Q8] | Yes (prefilled) | same | Fee receipts, audit | P19, P20 |
| 20 | Employee code prefix | default = short code | Prefilled | | Staff codes | P6 |
| 21 | Principal (existing staff, or new person: name and mobile) | | After create; not needed to create the school | "Enter a valid mobile" | Principal runs the rest of the setup | P5 to P11 |
| 22 | Effective date of Principal | date, default today, future allowed [USER Q4] | On assign or replace | "Pick today or a later date" | Old access ends on this date | P1 permissions |
| 23 | Leader role, scope | Vice Principal, Section Head, Coordinator; scope Whole school or class range | Yes | "Already in this role", "Choose a staff member" | Scoped access | P1, P9, P13 |

Edit rights: Owner and Full access edit everything except archive; Principal edits phone, email, address and timings only. All edits are audited with old and new values. Identifiers need Owner or Full access; the Principal sees them as Disabled fields with the reason "Ask a trustee to change identifiers".

## 5. Board packs and what gets loaded on create
- Pack per board: class structure, streams for 11 and 12, subjects with board codes, default periods per week, start month, document language [SRS data].
- Boards at launch: **CBSE, GSEB, ICSE, pre-primary** [USER Q9, ICSE added]. ICSE: April start, subject pack loaded by the platform team.
- On create: departments from the template, subjects per range, admission and receipt series, start month, status "Setting up", message "<name> created. Departments and subjects loaded." Pre-primary is activity-based: no period timetable.
- Packs only set defaults; every default is editable, nothing is fixed in code (BR-03-07).

## 6. Downstream check (who uses this data)
Departments and designations (P5, flow 5), staff directory (P6), academic year, classes, divisions, subjects (P7, P8, flow 6), timetable and bell schedule (P9, P10, flow 7), readiness checklist (P11, flow 8), student numbers (P12), RTE and quota (P14 to P16), fee receipts and prefixes (P19, P20), attendance days (P26), report cards and TC (P37, P41), government reports (P61 to P64). **No gap found:** each field above is collected here or is owned by a named later flow. Things later flows add (holiday list, house system, shifts) are not asked here.

## 7. Business rules and lifecycle
- Board is chosen per class range, not per Trust (BR-03-01). Short code is unique and locked after any number is issued (BR-03-02).
- Status: **Setting up → Live → Archived** (BR-03-03). A new school always starts in Setting up.
- **Go Live needs:** readiness checklist complete (P11) **and an 11-digit UDISE code** [USER Q2]. Missing UDISE shows "Add the UDISE code to go Live" and the button stays disabled with the reason. Reminder to Trustees 7 days after creation if UDISE is still empty.
- **One school, many class ranges** (CBSE English + GSEB Gujarati on one campus) [USER Q1]. Pre-primary is a range inside the school.
- **Archive:** Owner only, only for a **closed school**: blocked while students or dues are active, with a message listing what to clear first [USER Q7]. Archived = read-only, hidden from pickers; the Owner can restore it to the earlier status.
- **Principal:** at most one active Principal per school, scope Whole school. One person may be Principal of **two or more schools** [USER Q5]; the workspace switch picks the school. Cannot be removed, only replaced; cannot replace self. Replace takes effect on the chosen date (default today); the old Principal's workspace and sessions in that school end then; history ("Past principals") is kept; waiting approvals move to the new Principal [USER Q4].
- **Leaders:** Vice Principal, Section Head and Coordinator are three roles [USER Q6]. A person cannot hold the same role twice in a school. Removing a leader keeps the staff record. A staff member marked Left loses all leadership roles.
- Number series never repeat; a used series prefix changes only from the next academic year (BR-03-08).
- Changing a class range later never removes existing classes or students.

## 8. Notifications
School created, marked Live, archived (to Trustees); UDISE missing after 7 days (Trustee); assigned or replaced Principal (to Principal and Trustees); added or removed leader (to the person). SMS and WhatsApp for invites, in-app for the rest; quiet hours 9 pm to 7 am [SRS].

## 9. Edge cases
Duplicate short code in another letter case; overlapping class ranges with the same board and medium; From after To; same UDISE code on two schools of the Trust (warn, do not block); Principal mobile already on the platform (reuse the person); Principal invite not accepted; plan school limit reached; school with no Principal (Owner acts for setup); Owner is not a Principal so the log shows the governance role; very long school name; one person Principal of two schools; archive attempted with active students.

## 10. Screens (draft list, docs next)
1 Schools list (empty state, list, read-only role). 2 to 6 New school wizard: Basics, School profile (class ranges, management, campus, students), Identifiers (UDISE and numbers; can skip), Plan (students, plan, add-ons, coupon, free trial), Review and pay (what gets loaded, price, payment). 6 School profile (cards: Details, Boards and classes, Identifiers, Timings and numbering, Leadership summary, Status and checklist). 7 Edit school details (drawer; Principal variant with locked fields). 8 School settings (working days, timings, number formats). 9 Leadership (Principal card, other leaders, Past principals). 10 Assign Principal. 11 Replace Principal (with date). 12 Add leader. 13 Mark Live (blocked and ready states). 14 Archive and Restore. 15 Subscription and billing (schools, invoices, invoice drawer, cancel purchase). 16 Pay (first payment, renewal, restore). Wizard screens use the Setup bar and no sidebar (rule 8).

## 11. Sources
SRS Phase 3 and Phase 4 (artifact, 3 Oct 2026). UDISE+ is an 11-digit school code from the Ministry of Education portal (official). CBSE affiliation and school codes and GSEB recognition numbers differ in format, so they are free text. Comparable school ERP consoles create a campus in a short wizard with board and class ranges (secondary source).

## 12. Decisions and questions
- Q1 One school with class ranges. Q2 UDISE blocks go-live. Q3 Full short code prefix (BOP/2026/0001). Q4 Handover date, default today. Q5 Principal of several schools allowed. Q6 Section Head and Coordinator stay separate. Q7 Archive only a closed school. Q8 Receipt series per school, code in the prefix. Q9 ICSE included now. Q10 Start month defaults by board standard and is editable. All answered by the user on 2026-10-09.
- Q11 One academic year per school (user, 2026-10-09). A school with CBSE and GSEB classes has one year and one start month: default April if any CBSE or ICSE range exists, June if only GSEB; the Owner or Full access trustee can change it. Fees, attendance and rollover use that single year.

## 13. Built on 2026-10-17: screens, decisions, differences, open points
Code: `src/features/schools` (pages, parts, `newSchoolSlice.ts`), `src/domain/school.ts` (class ranges, presets, board pack summary, series, scopes), `src/mock/handlers/schools.ts`, `src/api/endpoints/schools.ts`, `src/api/dto/school.ts`. Routes: `/schools`, `/schools/new/{basics,profile,identifiers,plan,review}` (no sidebar), `/trust/billing`, `/trust/billing/pay/:schoolId`, `/schools/:schoolId`, `/schools/:schoolId/settings`, `/schools/:schoolId/leadership`; the school menu items open `/school/profile` and `/school/leadership`, which redirect to the school of the active workspace. The wizard entries are kept in the Redux slice `newSchool` (saved with the store, cleared when the school is created or the person signs out); the server is called only at **Create school**.

**Decisions made while building (please confirm):**
1. **School limits are gone.** The first build limited schools by plan (Starter 1, Standard 4, Plus 10). The billing redesign (section 15) removed it: the school is the billable unit, so any number of schools is allowed and each one pays for itself.
2. **Readiness is a stored number** (done of total) until flow 8 builds the checklist; a school created in the wizard starts at 0 of 10, so it cannot go Live until flow 8 exists. The seeded Demo School Thaltej is 10 of 10 to show the full path.
3. **A Principal is required to go Live** (with the UDISE code and the checklist). The brief only names UDISE and the checklist; a school without a Principal has nobody to run it, and the checklist row "Principal assigned" in flow 8 needs it anyway.
4. **Start month for a pre-school only campus** is June (the brief names CBSE/ICSE = April and GSEB = June only).
5. **Archive and Restore are buttons** in the Status card of the school profile (Owner only), not a menu.
6. **What a Principal may change:** contact details (address, district, state, PIN, phone, email), working days and timings, and the non-Principal leaders. Name, code, city, logo, boards, management, campus, intake, identifiers, year start and number formats show disabled with "Ask a trustee to change this." A Principal cannot replace themselves.
7. **Planned handover:** a Principal replaced on a later date stays Principal until then; the new one shows as "takes over on ..." and can be cancelled (Owner or Full access) before it starts. Only one handover can be planned at a time. Dates are India dates; a change dated today takes effect at once.
8. **Section Head** is a leader role of its own (`section_head`) next to Vice Principal and Coordinator (Q6). Scopes offered depend on the classes the school teaches.
9. **Staff table:** a minimal staff list (name, designation, mobile, school) exists so Assign Principal and Add leader can pick "an existing staff member". Flow 5 replaced it on 2026-10-17: the pickers now read the Flow 5 staff directory, Assign Principal creates a staff record with the designation Principal when the person is not on the staff yet, and a new Principal becomes head of Academic when nobody heads it. Add leader only offers people already on the staff list (changed 2026-10-17, Flow 5 brief section 13, item 16); there is no "Invite someone new" any more for leaders. Assign Principal and Replace Principal follow the same rule from the same date. The school's staff count is counted from the directory. A new school loads the 14 standard departments and 67 designations of Flow 5 (earlier: 10 departments). A person who is not staff is created from name and mobile and invited; a mobile already on the platform reuses that person.
10. **Locked numbers:** once a number is issued, the admission format, receipt prefix and start, and employee prefix are disabled with "Numbers have already been issued, so this prefix changes from next year."; the short code is locked too. The demo seed marks Demo School Bopal as issued.
11. **UDISE shared by two schools** shows a warning on the profile and never blocks.
12. **Logo:** the file name is kept (PNG or JPG up to 2 MB checked in the browser); file contents are not stored in the demo.
13. **The 7-day UDISE reminder and in-app notifications** (section 8) are not built; messages to invited people go to the message outbox only.

**Differences from the screen docs:** the Schools table shows at desktop width (1024 and up) and a card list below it, because eight columns do not fit a tablet. The wizard Back on step 1 goes to the Schools list.

**Open points:** what happens to a Principal's waiting approvals on handover (no approvals exist yet; they move when flow 11 is built), and who sees "UDISE missing" reminders.

## 14. API contract (types in `src/api/dto/school.ts`; every route needs a session; writes also answer `PAYMENT_NEEDED` when the trial ended unpaid)
Errors use the common shape `{ code, message, fields? }`. A Trust workspace works with `branchAccess` (all schools or a list); a school workspace sees only its own school.

| Method and path | Who | Request | Response |
|---|---|---|---|
| `GET /schools` | trustee | | `SchoolListDto` (items with `billing` state, `canCreate`, `createBlockedReason` = `READ_ONLY`, `needPayment`) |
| `GET /schools/defaults` | Owner, Full access | | `NewSchoolDefaultsDto` (incl. `trialAvailable`, `trialDays`, `canPay`); `READ_ONLY` when New school is not allowed |
| `GET /schools/code-available?code=` | Owner, Full access | | `{ available }` (case-insensitive) |
| `POST /schools` | Owner, Full access | `CreateSchoolRequest` (details, ranges, identifiers, `yearStartMonth`, `billing`: plan, students, add-ons, coupon, `startTrial`) | `SchoolDto` with status Setting up, departments, subjects, year and number series loaded; `CODE_TAKEN`, `TRIAL_USED`, `TRIAL_NOT_FOR_ENTERPRISE`, `PLAN_UNKNOWN`, `SLAB_TOO_SMALL`, field errors |
| `GET /schools/:id` | trustee, school roles of that school | | `SchoolDto` incl. `can` flags (`edit` full / contact / none, `settings` full / timings / none, `goLive`, `archive`, `restore`, `managePrincipal`, `manageLeaders`) |
| `PATCH /schools/:id` | Owner, Full access (all fields); Principal (contact fields only) | `SchoolDetailsInput` or `SchoolContactInput` | `SchoolDto`; `FIELDS_LOCKED`, `CODE_LOCKED`, `SCHOOL_ARCHIVED` |
| `PUT /schools/:id/settings` | Owner, Full access (all); Principal (timings only) | `SchoolSettingsInput` or `SchoolTimingsInput` | `SchoolDto`; `NUMBERS_LOCKED` with the locked field names |
| `GET /schools/:id/go-live` | Owner, Full access | | `GoLiveDto` (UDISE, checklist, Principal; `ready`, `blockedReason`) |
| `POST /schools/:id/go-live` | Owner, Full access | | `SchoolDto` Live; `NOT_READY`, `NOT_SETTING_UP` |
| `GET /schools/:id/archive-check` | Owner | | `ArchiveCheckDto` ("Clear these first: 312 active students, 14 open fee dues.") |
| `POST /schools/:id/archive`, `POST /schools/:id/restore` | Owner | | `SchoolDto`; `ARCHIVE_BLOCKED`, `RESTORE_NEEDS_PAYMENT` on restore after the paid period |
| `GET /schools/:id/leadership` | trustee, school roles | | `LeadershipDto` (principal, upcoming, leaders, past, scopes, classes, `can`, `replaceBlockedReason`) |
| `GET /schools/:id/staff-options` | those who may assign | | `StaffOptionDto[]` |
| `POST /schools/:id/principal` | Owner, Full access | `AssignPrincipalRequest` | `LeadershipDto`; `HAS_PRINCIPAL` |
| `POST /schools/:id/principal/replace` | Owner, Full access | `AssignPrincipalRequest` (effective date today or later) | `LeadershipDto`; `NO_PRINCIPAL`, `HANDOVER_PLANNED`, `ALREADY_IN_ROLE` |
| `POST /schools/:id/leaders` | Owner, Full access, Principal | `AddLeaderRequest` | `LeadershipDto`; `ALREADY_IN_ROLE` |
| `DELETE /schools/:id/leaders/:leaderId` | same | | `LeadershipDto`; a planned Principal handover is cancelled here; `PRINCIPAL_CANNOT_BE_REMOVED` for the current Principal |

## 15. Billing in this flow (built 2026-10-17)
Full model, rules and numbers: [docs/reference/billing-model.md](../../reference/billing-model.md). The School is the billable unit; the Trust is the customer. Code: `src/features/billing`, `src/domain/billing.ts`, `src/mock/billingService.ts`, `src/mock/handlers/billing.ts`, `src/api/endpoints/billing.ts`, `src/api/dto/billing.ts`.

**Screens added**
- **New school, Plan step** (`/schools/new/plan`): students (slab picked from the number, plans too small are disabled with the reason), add-ons, coupon (Apply and Remove, the server says why a coupon is refused), free trial or pay now (only when the Trust still has its trial), live price card (amount, coupon line before GST, GST 18%, total). Enterprise (over 1,000 students) shows "priced for your school"; the school is created and the price is agreed later.
- **New school, Review and pay** (`/schools/new/review`): the old Review plus a "Plan and payment" card. An Owner sees the payment panel and the button "Create school and pay Rs X". A Full access trustee sees "Create school" and the note that an Owner pays next. With the free trial the button is "Create school, start free trial". If the payment fails after the school is created, the school stays "Awaiting payment" and a toast says so.
- **Subscription and billing** (`/trust/billing`, screen 15): one row per school (plan, students, state badge, end date and days left, Pay or Renew, Cancel purchase), invoices list with an invoice drawer (billed to the Trust, GSTIN, school, credit note when refunded), Add a school, data export for a blocked school.
- **Pay** (`/trust/billing/pay/:schoolId`, screen 16): first payment, renewal and restore share the page; plan can be changed (students re-checked, slab auto-picked), coupon, UPI, card or net banking, and a demo-only "Payment fails" switch until the real gateway is connected. Only an Owner can pay.
- **School profile**: new Subscription card (state, plan, add-ons, paid on, year runs, Pay or Cancel purchase, slab warnings, read-only and blocked alerts). **Trust Home**: Subscription card (needs payment, next renewal, trial). **Schools list**: Subscription column and a "N schools need a payment" alert.
- **Mark Live** has a fifth item, **Payment** (the school must be paid, or on its free trial). Going Live starts the 12 months (or the trial days).
- **Archive and Restore**: restoring inside the paid period is free; after it the modal sends the Owner to Pay.
- **Blocked school**: a school workspace whose subscription ended opens `/payment-needed` ("<School> is on hold"), the Trust workspace stays open so an Owner can pay.

**Decisions taken while building (confirm):**
1. A coupon typed at New school is saved with the plan. If the payment then fails, the school keeps no coupon; the Owner types it again on Pay.
2. Add-ons with Trust scope (white-label parent app) are hidden in the plan picker until Trust-level purchase exists.
3. The UPI "pending" state is not built; the demo outcome is success or failed.
4. In the demo the Enterprise price is set by support later (`quotedPrice` on the subscription); the console will own this.
5. Reminders (30, 7, 1 days), the 12-month archive removal and the go-live deadline are derived from dates at read time. There is no scheduled job in the demo, so no reminder messages are sent.

**Open points for the user:** GST invoice layout and TDS to be checked with an accountant; the maximum archived time and data removal need a legal review (billing-model section 7); phone tap targets of shared inputs are 42px (shared kit).
