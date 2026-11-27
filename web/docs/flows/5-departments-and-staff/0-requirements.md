# Flow 5: Departments, designations and staff directory. Requirements brief

Written 2026-10-09 under the working process (docs/rules/6-working-process.md). Status: **BUILT 2026-10-17** (screens 1 to 12 and the import; build decisions and open questions in section 13, API contract in section 14). (Q1 to Q8 answered by the user; Q9 to Q12 are SRS rules applied as written, listed in section 12 so the user can still change them.)
Scope: CLIENT SIDE ONLY (web staff app, staff "My profile"). SRS Phase 5 (Departments, designations and reporting lines) and Phase 6 (Staff directory and staff logins). "Branch" in the SRS = **School** here. Source tags: [SRS] SRS Phase 5/6 (US, BR, FR). [F4] flow 4 brief. [USER] user decision 2026-10-09. [RES] research with sources in section 11.

## 1. Purpose and roles
Phase 5 turns the standard template of 14 departments and the designation catalog (section 5) into the school's own structure: turn departments on or off, rename, add, set a head, set level, reports-to, default access role and app login per designation. Phase 6 adds every employee once, with job details, manager (from the designation), app invite, documents and leave/left handling. Later flows read this record: teacher allocation and timetable (flow 7), attendance and leave (13), payroll, transport, library.

| Role | What they can do | Source |
|---|---|---|
| Owner, Full access trustee | Everything in every school, including Trust-level departments | SRS perm |
| Approver, View only trustee | View everything, change nothing, banner on screen; no staff documents | US-05-10, SRS perm |
| Principal | All actions in own school; can give Principal and Leadership roles to designations; add, edit, mark as left; view documents | SRS perm |
| Administrative Officer (access role "Office admin") | Departments, designations, reporting lines, default roles (not Principal or Leadership role); staff add, edit, import, invite, documents | SRS perm |
| HR Executive (access role "HR") | Same as Administrative Officer for staff; for departments only if the school grants it, else view only | SRS perm |
| Vice Principal, Coordinator | View staff list and profiles in own scope; no documents | SRS perm |
| Staff (any) | See own profile and documents; ask for a correction | US-06-05 |

## 2. Upstream (must exist)
- School exists with campus type, short code, Principal assigned (flow 4). Department template and designation catalog are loaded when the school is created [SRS US-05-01].
- Role and scope engine, OTP sign-in, SMS and WhatsApp invites (flow 1).
- Subjects list (flow 6, P8): "subjects this person can teach" can stay empty until then.

## 3. Prefill (never ask twice)
School short code feeds the employee code (`BOP-0001`, from flow 4 employee prefix). The Principal named in flow 4 is already a staff record with designation Principal and is head of Academic. Owner and Trust members are not staff unless added.

## 4. Fields collected in this flow
### 4a Department
| Field | Format | Required | Validation | Used later by |
|---|---|---|---|---|
| Name | text, 60 | Yes | unique in the school, any letter case: "Already exists" | everywhere |
| In use | tick | Yes | cannot switch off with active staff: "Move or mark as left the 4 active staff in this department first" | staff form, filters, checklist |
| Head of department | Active staff of the department, plus Principal, Vice Principal, Administrative Officer | Needed for checklist | "Not set" until chosen; becomes Not set when the head leaves | approvals in P17, P18, P21, P28 |
| Custom or template, Trust-level | flag | | template: switch off or rename only; custom: delete only if no staff and no designation in use | |

### 4b Designation
Name (60, unique in school), Department, Level 1 to 6 (1 most senior, default 4), Reports to (any other designation, or "Top of school"; loop refused; warning but no block if reporting to a more junior level [SRS BR-05-06]), Default access role (one per designation at launch [SRS]), App login Yes or No ("No login" forced when No), **Police verification required** Yes or No [USER Q5], Teaching Yes or No (counts as teaching staff). Trust-level designations add a scope: all schools or chosen schools [USER Q1].

### 4c Staff record
| # | Field | Format | Required | Validation / message | Why we ask | Used later by |
|---|---|---|---|---|---|---|
| 1 | Full name | 2 to 100 | Yes | "Enter the full name" | identity | everywhere |
| 2 | Mobile | 10 digits, starts 6 to 9 | Yes | "Enter a valid 10-digit mobile", "Already used by <name>" | login, invite | flow 1, P13 |
| 3 | Email | email | No | format | notices, payroll | P43 |
| 4 | Gender, date of birth, photo | pick, date (18+ on joining), JPG or PNG | No | "Must be at least 18 on the joining date" | profile, forms | P41, P43 |
| 5 | Address | text | No | | records | P43 |
| 6 | Department, Second department (optional) | pick (only departments in use) | Yes | "Choose a department" | structure | all |
| 7 | Designation | pick (only this department) | Yes | "Choose a designation" | role, manager | P9, P13 |
| 8 | Employment type | Permanent, Probation, Contract, Part-time, Visiting | Yes | pick | payroll, leave | P13, P43 |
| 9 | Joining date | date, not more than 90 days ahead | Yes | "Enter the joining date" | service record | P13, P43 |
| 10 | Employee code | pattern `BOP-0001`, up to 20, auto, editable | Yes | "Code already used", never reused | registers | all |
| 11 | Qualifications | text | No | | affiliation checks, profile | P61 |
| 12 | Subjects this person can teach | ticks from school subject list | Teachers: later | | teacher allocation | P9 |
| 13 | Weekly period limit | number | No | | timetable | P9, P10 |
| 14 | App access | Send invite now, or No app access; role from designation, changeable per person (not Principal or Leadership) | Yes | | sign-in | flow 1 |
| 15 | **PAN** [USER Q8] | 10 characters, capitals | No | "PAN must be 5 letters, 4 digits, 1 letter" | payroll TDS (P43) | P43 |
| 16 | **Aadhaar last 4 digits** [USER Q8] | 4 digits only, never the full number | No | "Enter the last 4 digits" | ID match | P43, P61 |
| 17 | Consent line for 15 and 16 | required tick when either is filled | | "I have the staff member's consent to keep these details" | DPDP Act | audits |
| 18 | Status | Active, On notice (with last working day), Left (with date) | system | last working day after joining date and today | access end | P13, P43 |

Edit rights: HR, Office admin and Principal edit; Left is read-only. PAN and Aadhaar last 4 are shown masked and opened only by HR, Office admin, Principal and Owner; every view is logged. Staff cannot edit job details; they use "Ask for a correction".

### 4d Staff documents
Types: ID proof, Qualification, Police verification (issue date, valid until, reminder 30 days before), Other. PDF, JPG or PNG up to 5 MB. Own documents visible to the person; others only to HR, Office admin, Principal and Owner. Deletes are logged [SRS US-06-10]. **Police verification missing** shows as a red "Missing" when the designation requires it [USER Q5].

## 5. Designation catalog (research, section 11)
Loaded as the template; each school adds, renames, hides or deletes custom ones [USER Q7]. Format: Designation (level, reports to, default role, login, police verification, teaching).

**Academic:** Principal (1, top, Principal, Yes, Yes); Vice Principal (2, Principal, Leadership, Yes, Yes); Section Head (3, Vice Principal, Leadership, Yes, Yes); Coordinator (3, Vice Principal, Leadership, Yes, Yes); Examination Coordinator (3, Vice Principal, Leadership, Yes, Yes); PGT Post Graduate Teacher (4, Coordinator, Teacher, Yes, Yes, teaching); TGT Trained Graduate Teacher (4, same); PRT Primary Teacher (4, same); Pre-primary Teacher (NTT) (4, same); Physical Education Teacher (4, same); Art Teacher, Music Teacher, Dance Teacher, Yoga Teacher (4, same); Computer Teacher (4, same); Special Educator (4, Coordinator, Teacher, Yes, Yes, teaching); Counsellor and Wellness Teacher (4, Vice Principal, Staff, Yes, Yes); Substitute Teacher (4, Coordinator, Teacher, Yes, Yes, teaching); Teaching Assistant (5, Coordinator, Staff, Yes, Yes); Lab Assistant (5, Coordinator, Staff, Yes, Yes); Class Attendant (5, Coordinator, No login, No).
**Administration and Office:** Administrative Officer (2, Principal, Office admin, Yes, No); Office Superintendent (3, Administrative Officer, Office admin, Yes, No); Personal Assistant to Principal (4, Principal, Office admin, Yes, No); Office Clerk (4, Office Superintendent, Office, Yes, No); Data Entry Operator (4, Office Superintendent, Office, Yes, No); Peon or Office Attendant (5, Office Superintendent, No login, No).
**Accounts:** Accounts Manager (3, Administrative Officer, Accounts, Yes, No); Accountant (4, Accounts Manager, Accounts, Yes, No); Cashier (4, Accountant, Cashier, Yes, No); Accounts Clerk (5, Accountant, Accounts, Yes, No).
**HR:** HR Manager (3, Administrative Officer, HR, Yes, No); HR Executive (4, HR Manager, HR, Yes, No).
**Admissions and Front Office:** Admissions Head (3, Administrative Officer, Front desk, Yes, No); Admission Counsellor (4, Admissions Head, Front desk, Yes, No); Front Desk Executive or Receptionist (4, Admissions Head, Front desk, Yes, No).
**Transport:** Transport Manager (3, Administrative Officer, Transport, Yes, Yes); Transport Supervisor (4, Transport Manager, Transport, Yes, Yes); Driver (5, Transport Manager, Driver app, Yes, Yes); Bus Attendant or Conductor (5, Transport Manager, Driver app, Yes, Yes).
**Library:** Librarian (4, Vice Principal, Library, Yes, Yes); Assistant Librarian (5, Librarian, Library, Yes, Yes).
**Computer Lab and IT:** IT Manager (3, Administrative Officer, IT, Yes, No); System Administrator (4, IT Manager, IT, Yes, No); Computer Lab Assistant (5, IT Manager, IT, Yes, Yes); IT Support Executive (5, IT Manager, IT, Yes, No).
**Store and Purchase:** Store Incharge (4, Administrative Officer, Store, Yes, No); Purchase Officer (4, Administrative Officer, Store, Yes, No); Store Assistant (5, Store Incharge, Store, Yes, No).
**Facilities and Maintenance:** Facilities Manager (3, Administrative Officer, Staff, Yes, No); Electrician, Plumber, Gardener, Maintenance Staff (5, Facilities Manager, No login, No, police verification Yes for all).
**Security:** Security Supervisor (4, Administrative Officer, Security, Yes, Yes); Security Guard (5, Security Supervisor, Security, Yes, Yes).
**Housekeeping:** Housekeeping Supervisor (4, Facilities Manager, Staff, Yes, Yes); Housekeeping Staff (5, Housekeeping Supervisor, No login, No, Yes); Ayah or Helper (5, Housekeeping Supervisor, No login, No, Yes).
**Hostel (off for Day schools):** Hostel Warden (3, Principal, Hostel, Yes, Yes); Assistant Warden (4, Hostel Warden, Hostel, Yes, Yes); Matron (4, Hostel Warden, Hostel, Yes, Yes); Mess Incharge (4, Hostel Warden, Hostel, Yes, Yes); Cook (5, Mess Incharge, No login, No, Yes); Hostel Attendant (5, Hostel Warden, No login, No, Yes).
**Health:** Medical Officer (3, Principal, Health, Yes, Yes); School Nurse (4, Medical Officer, Health, Yes, Yes).
Total 67 designations in 14 departments (an earlier draft said 71; that was a counting error, see section 13). Final check against real staff lists of 5 schools before launch [SRS open point kept].

## 6. Downstream check
Teacher allocation and timetable (P9, P10, flow 7): teaching flag, subjects, weekly limit. Attendance and leave (P26 to P28, flow 13): manager from designation, employment type. Staff app and profile (P33). Payroll (P43): PAN, Aadhaar last 4, employment type, joining date. Transport (P44, P45): driver and attendant police verification. Library (P47), Store (P48), Hostel (P55), Health (P56). Compliance reports (P61, P62): qualifications, staff counts, police verification. Approvals (P17, P18, P21): department heads. **No gap found.** Bank account, salary structure, leave balances belong to payroll and leave flows.

## 7. Business rules and lifecycle
- Departments and designations belong to one school; changing one never changes another school. Trust-level departments are managed only by Owner and Full access, shown read-only to schools with a "Trust" label [SRS BR-05-01, BR-05-02; USER Q1].
- Department with active staff cannot be switched off. Template departments cannot be deleted. Designation name unique in the school; a designation with active staff cannot be deleted.
- Manager is found from the designation's reports-to, not set per person [SRS BR-05-07]. The default role is a starting point; one person's role can be changed [BR-05-08]. Principal and Leadership roles only from flow 4 [BR-06-05].
- A person is stored once; mobile unique per person. A staff record is never deleted. Left records are read-only and keep history. Employee codes are never reused [BR-06-01 to BR-06-04].
- **Status:** Active → On notice → Left (auto Left the morning after the last working day, HR told). Mark as Left ends app access, sessions, roles, class teacher and department head posts and allocations at once; Principal and Coordinator are told. The Principal cannot be marked Left until a Trustee replaces them [BR-06-07].
- **Reinstate:** Principal or Owner can reinstate a Left person within 7 days: same record, invite re-sent, roles not restored (re-assign). After 7 days the person is added again with a new record and joining date [USER Q4].
- **Two schools:** same mobile in a second school offers to add the person to it; one person, two staff records, one weekly period limit per school; leaving one school never changes the other [USER Q3].
- Invites: no invite for designations with app login No, even in an import [BR-06-06]; resend limit 3 a day.
- Import: .xlsx or .csv up to 2,000 rows; dry run with OK or error per row; import valid rows only; error file download.
- Documents of a Left person are kept until the Trust deletes them. The Trust setting shows a default of **3 years after leaving, to be confirmed with the legal adviser** [USER Q6, marked "Draft: legal review pending"].

## 8. Notifications
Head of department set (to that person); head left (to Principal); default role of a designation changed and applied (to the staff concerned); staff added with app access, invite resent (to staff); marked as left (Principal, Coordinator); automatic Left (HR); police verification expiring in 30 days (HR); correction request (HR) [SRS].

## 9. Edge cases
Staff without a mobile (drivers, helpers): mobile is required by the SRS, so such staff are added with a family or supervisor number marked "Shared number" [see section 12 Q12]. Designation renamed while staff hold it; department switched off with no staff; head leaves; same person added twice (mobile match); Principal marked Left; rejoining after more than 7 days; import with duplicate mobile; Hostel department off for a Day school; Trust-level department seen by a school user; 70 staff in the list (pagination); long names; staff with no app login (shown "No login"); two departments for one person.

## 10. Screens (draft list, docs next)
1 Departments and designations (department list left, designation table right; Trust departments tab). 2 Add or rename department (drawer). 3 Add or edit designation (drawer, with police verification and teaching flags). 4 Reporting lines (tree window). 5 Set head of department (drawer). 6 Staff list (filters, counts, search, import button). 7 Add or edit staff (drawer, three sections). 8 Staff profile (tabs: Details, Job, Documents, Access). 9 Staff documents tab and upload. 10 Import staff: upload and dry run. 11 Mark as On notice, Mark as Left (modal) and Reinstate. 12 My profile (staff view). Extra states: empty list, no results, View only, Principal marked-left block.

## 11. Sources
SRS Phase 5 and Phase 6 (artifact, 3 Oct 2026). [RES] CBSE Affiliation Bye-Laws on cbse.gov.in (Principal, Vice Principal, teacher qualifications clause 5.1, counsellor and wellness teacher, special educator as a post-affiliation condition); CBSE library SOP (Librarian and Assistant Librarian); individual school and KVS staff lists show PGT, TGT, PRT, NTT, PET, PTI, Lab Assistant, Librarian, sub-staff (peon), office assistants (secondary sources: school pages). CBSE sets no official list of titles; the catalog above is a product choice built from these and the SRS template. DPDP Act: collect only what is needed, with consent.

## 12. Decisions and questions
- Q1 Trust-level departments included now. Q2 No subject heads; only the 14 template departments. Q3 Teacher in two schools, one period limit per school. Q4 Reinstate within 7 days by Principal or Owner. Q5 Police verification flag per designation. Q6 Documents of a left person kept with a Trust setting (default 3 years, to be confirmed). Q7 Designation catalog researched (section 5), school edits it. Q8 PAN and last 4 digits of Aadhaar are collected, with a consent line, masked, logged. (All user, 2026-10-09. Q8 goes beyond SRS BR-06-08, which says not to collect them unless the Trust decides; the Trust decides here.)
- Applied from the SRS as written (change on request): Q9 a designation reporting to a more junior level only warns. Q10 one default access role per designation at launch. Q11 manager always by designation. **Q12:** a staff member needs a valid mobile; staff without their own phone use a "Shared number" tag (family or supervisor number). Confirmed by SRS rule "mobile required"; the tag is our UI answer.

## 13. Build decisions and findings (2026-10-17, built)
Built: screens 1 to 12 and the import. Where the brief or the screen docs were silent or wrong, this is what was done. **Items marked QUESTION need a yes or no from the user.**

1. **Designation count is 67, not 71.** Section 5 listed 67 rows but its total line said 71 (a counting error). All listed rows are loaded; none were dropped. The total line above is corrected.
2. **14 departments, not 10.** Flow 4's school pack loaded 10 departments. The pack now loads the 14 of section 4a (so a new school gets 14 departments and 67 designations). Flow 4's "10 departments" wording in its docs was updated. The Hostel department is off for a Day school and can be switched on for a Residential or Day and boarding campus.
3. **Employee codes are `BOP-0001`** (4 digits, no letter). The old demo codes `BOP-E001` were renamed everywhere. Codes are never reused, even after a person left.
4. **Shared number and login (Q12), decided 2026-10-17 (user).** A number that does not belong to the person (family, supervisor or school phone) is added with "This number does not belong to the person". Such a person gets no invite and no login for now, and the number is kept as a contact only (several staff can share it; it is not checked for uniqueness). **Later, when the person has their own number, HR, Office admin, the Principal or an Owner opens their profile, Access tab, and chooses Give app login:** enter the person's own mobile (it must not belong to anyone else) and an optional email; the person record gets that number, the type becomes a normal number and an invite is sent. The number type cannot be changed in Edit. Designations without an app login (Peon, Driver helper and similar) cannot be given login this way. Own-number staff can also be added with No app access and invited later (Send invite).
4b. **Block and unblock app access (user, 2026-10-17).** Anyone with authority can stop a person's app access without touching their staff record: **Block access** (a reason of at least 3 characters is required and kept in the log) signs the person out at once, ends their workspace, cancels a waiting invite and sends them a message; **Unblock access** restores it (a person who never signed in gets a new invite). Authority: an Owner and the Principal can block any staff member who is not a leader; Office admin and HR can block staff whose access role is not Principal or Leadership; Vice Principal, Coordinator, Section Head and everyone else cannot. Nobody blocks themselves. Leaders are removed from Leadership, not blocked. A blocked person cannot be made a leader until unblocked. Leaving clears a block (access ends anyway). The staff list has a Blocked filter. Log lines: `staff_login_given`, `staff_access_blocked`, `staff_access_unblocked`. **PROVISIONAL (user, 2026-10-17): keep this split for now; the exact authority comes from school management when the design partner is on board.** Not built, to decide then: whether Office admin and HR may block at all, a Vice Principal blocking inside their own scope (needs Flow 6), and an automatic end date for a block.
5. **Subjects a person can teach are not built.** They need the flow 6 subject list. The profile shows only the weekly period limit. Flow 6 adds "Subjects" to the Job tab and to the Add staff form.
6. **HR Executive and departments.** HR sees Departments and designations as view only (the brief said "only if the school grants it"; there is no such school setting yet, so the default of view only applies).
7. **Own-scope for a Vice Principal or Coordinator is not applied.** The brief says "view staff list in own scope". There is no scope data on staff yet (flow 6 gives classes), so a Vice Principal and a Coordinator see the whole school list, read-only. Documents stay hidden from them. QUESTION: is that acceptable until flow 6?
8. **Principal is added only from Leadership (flow 4).** Add staff does not offer the Principal designation or the `principal` and `leadership` access roles. A designation with the Leadership role (for example Vice Principal) is added here as plain Staff access; the leader role is then given from Leadership (flow 4).
9. **An unreadable PAN and Aadhaar stay masked in the form.** On Edit the fields are blank with "Saved as AB…. Leave blank to keep it". Blank means keep. **Resolved 2026-10-17 (user: yes):** the Identity card has "Remove PAN and Aadhaar" (confirm dialog) for HR, Office admin, the Principal and an Owner, on a person who has not left. It clears PAN, Aadhaar and consent together and logs `staff_identity_removed` (who and when, never the numbers).
10. **Import accepts .xlsx and .csv.** **Resolved 2026-10-17 (user approved a new library):** `read-excel-file` reads the first sheet; it is loaded only when an .xlsx is picked, so the main bundle does not grow. Numbers and date cells become text (a mobile typed as a number keeps all its digits); older .xls files are refused with a hint to save as .xlsx. Dates may be typed 17/10/2026 or 2026-10-17. Tested with a real file (`src/features/staff/fixtures/staff.xlsx`).
11. **Left is applied when read.** The mock has no timers: a person on notice becomes Left the first time the list or profile is read after the last working day (`settle`). The real server does it at midnight.
12. **Reinstate sends a fresh invite** if the person had app access; the earlier access, leadership roles and head posts are not restored (as the brief says).
13. **Notifications go to the message outbox only** (head set, role changed, staff added, left, correction asked). There is no in-app bell yet (flow 14). The correction request text goes to the HR Executive of the school.
14. **Reporting lines cap at 8 levels in the drawing** so a damaged chain can never freeze the page; saving a loop is refused by the rules.
15. **Kit fix.** Tabs and breadcrumb links are now 44 px high on phones (the kit predated the rule).
16. **Add leader only offers people already on the Staff list. Decided 2026-10-17 (user: option A).** A leader must be a staff member first (added under Staff, or Assign Principal, which creates the record). Add leader no longer has "Invite someone new"; the drawer shows the staff list with a link "Add them under Staff". The server refuses `mode: new` with `ADD_STAFF_FIRST`. Only staff with their own mobile number (login) and not blocked are listed. **Assign Principal and Replace Principal follow the same rule (user, 2026-10-17):** the person must be on the staff first (this Trust, own mobile, not blocked); `mode: new` is refused with `ADD_STAFF_FIRST`. Choosing a staff member of another school of the Trust creates their staff record in this school with the designation Principal; choosing a person already on this school's staff keeps their record as it is. **PROVISIONAL (user, 2026-10-17): keep as built.** To decide with the design partner: whether the designation of a person already on this school's staff changes to Principal (then the replaced Principal's designation would also need a rule).

## 14. API contract (REST the mock mirrors)
All paths are under `/schools/:id`. Caller role decides what is returned; every list and profile carries `can` flags and a `readOnlyReason` for the screen. Errors use `{ code, message, fields? }`.

| Method and path | Purpose | Notable errors |
|---|---|---|
| GET `/structure` | Departments (school and Trust, with heads, counts, `switchBlocked`, `locked`, `canDelete`), designations, `can`, `trustSchools` | NOT_ALLOWED (teacher, driver) |
| POST `/departments` | Add a department (`scope: school` or `trust` with `schools: 'all' or ids`) | VALIDATION_ERROR (name taken), NOT_ALLOWED (Trust scope needs Owner or Full access) |
| PATCH `/departments/:did` | Rename, switch on or off | DEPARTMENT_HAS_STAFF, NOT_NEEDED (Hostel of a day school), NOT_ALLOWED (Trust department) |
| DELETE `/departments/:did` | Delete a custom department | TEMPLATE_DEPARTMENT, DEPARTMENT_HAS_STAFF |
| GET `/departments/:did/head-options` | Staff who may head it | |
| POST `/departments/:did/head` | Set or clear head (`staffId` or null) | VALIDATION_ERROR (`staffId` not in the list) |
| POST `/designations` | Add (name, department, level 1 to 6, `reportsToId`, role, teaching, police) | VALIDATION_ERROR (name, loop), ROLE_NOT_ALLOWED |
| PATCH `/designations/:did` | Change; `applyToHolders` gives the new role to current holders | same as add |
| DELETE `/designations/:did` | Delete | DESIGNATION_IN_USE, PRINCIPAL_DESIGNATION |
| GET `/staff?q&department&designation&type&access&status&page&pageSize` | Directory with counts and `can` | NOT_ALLOWED |
| GET `/staff/options` | Departments, designations, next code, roles for the form | |
| GET `/staff/mobile-check?mobile&exceptStaffId` | `free`, `here` (already in this school) or `elsewhere` (another school of the Trust) | |
| GET `/staff/me` | The signed-in person's own record | NOT_FOUND |
| GET `/staff/:sid` | One person | NOT_FOUND |
| POST `/staff` | Add; `useExistingPerson` adds a person of another school | PERSON_ELSEWHERE, LEFT_RECENTLY, VALIDATION_ERROR, READ_ONLY, SCHOOL_ARCHIVED, PAYMENT_NEEDED |
| PATCH `/staff/:sid` | Edit | STAFF_LEFT, MOBILE_LOCKED, MOBILE_IN_USE |
| GET `/staff/:sid/leave-impact` | What Mark as left will end | |
| POST `/staff/:sid/status` | `notice`, `cancel_notice`, `left`, `reinstate` | PRINCIPAL_CANNOT_LEAVE, REINSTATE_OVER, NOT_ALLOWED |
| POST `/staff/:sid/invite` | Send or resend the invite | INVITE_LIMIT (3 a day), ALREADY_ACTIVE |
| GET `/staff/:sid/identity` | Unmasked PAN and Aadhaar last 4, logged | NOT_ALLOWED |
| POST `/staff/:sid/login` | Give app login to a person added with a shared number (`mobile`, `email?`) | VALIDATION_ERROR (MOBILE_IN_USE), HAS_NUMBER, NO_LOGIN, STAFF_LEFT, READ_ONLY |
| POST `/staff/:sid/access` | Block or unblock app access (`action`, `reason` when blocking) | NOT_ALLOWED, ALREADY_BLOCKED, NOT_BLOCKED, VALIDATION_ERROR |
| DELETE `/staff/:sid/identity` | Removes the saved PAN, Aadhaar and consent; returns the staff record; logged | NOT_ALLOWED, STAFF_LEFT, NO_IDENTITY, READ_ONLY |
| GET, POST `/staff/:sid/documents`, DELETE `/staff/:sid/documents/:did` | Documents, with `missing` police verification | VALIDATION_ERROR (file, dates), NOT_ALLOWED |
| POST `/staff/me/correction` | Ask HR for a correction | VALIDATION_ERROR |
| POST `/staff/import/check`, POST `/staff/import` | Dry run and import of up to 2,000 rows (`fileName`, `rows`) | VALIDATION_ERROR, READ_ONLY |

Client: `src/api/endpoints/staff.ts`. Tags: `Structure` (departments and designations) and `Staff` (directory, profiles, documents). Flow 4 mutations that change the Principal or leaders also refresh both.
