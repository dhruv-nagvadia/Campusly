# Flow 9: Student records, families, import and divisions: requirements brief

Role: Administrative Officer (main), Coordinator, Class teacher, Principal. Office staff and Vice Principal view. Trustee Owner approves corrections like the Principal; Trustee View only reads. Parent has no access in this flow (Release 3).
SRS: Phase 12 (Student and family records) and Phase 13 (Student import, divisions and roll numbers), applied with the user answers of 2026-10-10 (section 10).
Surface: client web staff app (1440 x 900) and the Teacher app "My class" list (phone, drawn only as the web version in this flow).
Status: brief written 2026-10-10. Conflicts were put to the user and answered the same day (section 10). Non-blocking points are in section 11.

## 1. Purpose and roles
One permanent record per student and one record per family; every academic year adds a new enrolment row (class, division, roll number, status) so history is never overwritten. The flow also brings an existing school's students in from Excel, places them in divisions and gives roll numbers. Fees, attendance, exams, transport, certificates, UDISE+, APAAR and board forms read from this record, so every field they need is collected here once (rule 7).

| Role | Can do (source) |
|---|---|
| Administrative Officer | Add and edit students and guardians, record consent, upload and verify documents, raise corrections, change status, import students and photos, import history and roll back, move and bulk-move students (SRS perm) |
| Office staff (admission desk, front office) | View and search students and families; upload documents; cannot verify, change status or see full identifiers (SRS perm) |
| Principal | Everything in the branch; approve or reject corrections; approve unlock after exams started (SRS perm, user answer) |
| Vice Principal | View students of the branch (SRS perm) |
| Coordinator | Place and balance divisions, apply roll number rule, lock and unlock, in own class scope (SRS perm, Flow 4 scope) |
| Class teacher | View and confirm own division's roll list; own class list with masked mobile and medical alerts; no edit (SRS perm) |
| Trustee Owner / Full access | View students of all schools; Owner level can approve corrections (SRS perm); Full access sees but cannot approve (SRS wording is "Owner level") |
| Trustee Approver, View only | Read only |
| Parent | None here; own children from Release 3 (SRS perm) |
| Platform admin | Counts only (field catalogue section 10) |
| System | Admission number, duplicate check, sibling link, document checklist, staging checks, notifications (SRS) |

## 2. Upstream (what must exist; nothing is asked twice)
| Need | From | Flow |
|---|---|---|
| School, short code, admission number format and start number (default `BOP/{YYYY}/0001`), students allowed (Co-ed, Boys, Girls), board, medium, class range | School profile and settings | 4 |
| Principal, Vice Principal, Section Head, Coordinator (scope) | Leadership | 4 |
| Staff directory for class teacher and verifier names | Staff | 5 |
| Academic year (Current or Upcoming), classes, divisions with capacity (1 to 80), home room, medium, stream, elective groups | Classes and divisions | 6 |
| Class teacher and co-class teacher per division | Teacher allocation | 7 |
| Setup checklist step "Everyone in a division with roll numbers" (SRS US-13-13, Could) | Flow 8 | 8 |
| Consent wording text and version (Trust level) | Trust settings, Flow 3 / platform | 3 |

## 3. Data collected (field table)
Legend: R required now, O optional, L can be added later. Edit: AO Administrative Officer, P Principal, T class teacher (none). Audit: every change to a student, guardian, family or enrolment is in the activity log with old and new values (BR-01-04). V = needs verification (document or consent).

### 3.1 Student master (SRS FR-12-03, user answers 1 and 4)
| # | Field | Format and validation | Req | Why and later use | Edit | V |
|---|---|---|---|---|---|---|
| 1 | Admission number | auto from school format, or typed old number; unique in school; never reused (BR-12-02) | R | Fees, TC, certificates, photo match, receipts | AO (only at create) | |
| 2 | First name | 1 to 50 letters, spaces, dots | R | Everywhere | via correction | document |
| 3 | Middle name | up to 50 | O | Certificates, UDISE+ | via correction | document |
| 4 | Surname | 1 to 50 | R | Everywhere, family name | via correction | document |
| 5 | Gender | Male, Female, Other (list: open point 11.1) | R | Division balance, UDISE+, boys-first roll rule | via correction | document |
| 6 | Date of birth | real date, not in future; shown in figures and words; class age warning only | R | Age rules, RTE cut-off, certificates | via correction | document |
| 7 | Photo | JPG or PNG, up to 2 MB | O | Profile, ID card, app | AO, bulk upload | |
| 8 | Blood group | A+ A- B+ B- O+ O- AB+ AB- or empty | O | Health, ID card | AO | |
| 9 | Category | General, OBC, SC, ST, EWS; needs consent | O | UDISE+, RTE, scholarships | AO | consent |
| 10 | Religion | pick list; needs consent | O | UDISE+ | AO | consent |
| 11 | Mother tongue | pick list | O | UDISE+, language support | AO | |
| 12 | Nationality | default Indian | O | UDISE+ | AO | |
| 13 | Medium of instruction | from class, prefilled | R | Timetable, certificates | AO | |
| 14 | CWSN type and BPL flag | type list (UDISE+), yes/no | O | UDISE+, Documents list, welfare | AO | document |
| 15 | RTE flag | yes/no, set by admission (Flow 10) or here | O | RTE reports, fee waiver, Documents list | AO | document |
| 16 | Aadhaar | 12 digits; encrypted; only last 4 shown; consent first (US-12-03) | O | UDISE+, scholarship DBT | AO | consent |
| 17 | UDISE+ PEN | 11 digits | O | UDISE+ | AO | |
| 18 | APAAR ID | 12 digits; status Generated, Consent pending, Not started | O | APAAR, board forms | AO | consent |
| 19 | Previous school | text, 100 | O | TC, Documents list | AO | |
| 20 | Date of joining | date | R (default today) | Fees, certificates | AO | |
| 21 | Status | Active, Left, TC issued, Alumni, Detained (user answer 2) | R | Lists, fees, reports | AO (Left, Detained, Active); TC issued by Flow 41; Alumni by year end | |
| 22 | Medical alert | text 100 (for example Peanut allergy) | O | Teacher list, health module (P55) | AO | |
| 23 | Current address and permanent address (line 1, line 2, area, city, district, state, PIN 6 digits, same-as toggle) | | R current / O permanent | Family address, transport (P44), certificates, UDISE+ | AO | |
Fields in the field catalogue that belong to later modules are collected there, not here (user answer 1): health details, vaccination, insurance and emergency doctor (P55); house (P57); transport need and pick-up point (P44); optional services (P18); scholarship amount and DBT bank account (P17, P18); name in Gujarati and name as on birth certificate (P16 certificates); languages known (P8 subjects). The Student profile reserves their tabs (SRS FR-12-15).

### 3.2 Family and guardians (SRS FR-12-06, FR-12-07, user answer 3)
| # | Field | Format and validation | Req | Why and later use |
|---|---|---|---|---|
| 24 | Family ID, family name | auto; "<Surname> family" | auto | Sibling fee rules (P18), parent app |
| 25 | Guardian name | 1 to 100 | R (at least one) | Messages, receipts |
| 26 | Relation | Father, Mother, Guardian, Grandparent, Uncle / aunt (list to confirm, point 11.2) | R | Contact rules |
| 27 | Mobile | 10 digits starting 6 to 9; one number belongs to one family (BR-12-05) | R (primary) | Parent app login, alerts, sibling link |
| 28 | Email, occupation, annual income band, education | | O | RTE/EWS, reports |
| 29 | Primary contact | exactly one per family (BR-12-06) | R | Alerts, parent app |
| 30 | Emergency contact flag | | O | Safety |
| 31 | Can pick up child, receives messages | flags | O | Gate (P43), notifications |
Up to 4 guardians per student (BR-12-07). Authorised pick-up persons (user answer 3): name, relation, mobile, photo, ID proof, valid till; for gate security (P43).

### 3.3 Enrolment per year, documents, corrections, consent
| Entity | Fields | Rules |
|---|---|---|
| Enrolment | academic year, class, division (or none), roll number, status, status date, status reason, division history (division, from date, to date), pinned flag | One active enrolment per student per year (BR-12-03); closed year read-only (BR-12-10); roll number unique in a division |
| Subject choices (user answer 4) | per elective group of the class: chosen subject | Read by Flow 7 elective blocks and exams; import takes optional columns |
| Documents | type, file (PDF, JPG, PNG, 5 MB), status Missing, Uploaded, Verified, uploaded by and date, verified by and date, version, remark | Required list built from category, RTE, CWSN, previous school (FR-12-10) |
| Correction request | field (first, middle, last name, date of birth, gender), old, new, reason, document, status Pending, Approved, Rejected, raised by, decided by, dates | Maker cannot approve (BR-12-04); document required |
| Consent | student, guardian, purpose (Aadhaar, category, religion, APAAR), wording version, method (signed form, app), date, withdrawn on, form scan | Before storing the sensitive fields (FR-12-16) |
| Division roll lock | division, locked yes or no, locked by and on, confirmed by class teacher and date, unlock reason | |
| Roll number setting | school, default rule | One rule per school (user answer 7); Coordinator may choose another rule for one class when applying |
| Import job | id, school, year, type (students, photos), file name, rows, valid rows, error rows, sibling links, status Draft, Imported, Failed, Rolled back, run by, started, finished, error file, consent confirmed by and date | Draft kept 7 days, one open draft per school, uploader and Principal (user answer 6) |

## 4. Statuses and rules
- Student status: Active, Left, TC issued, Alumni, Detained. Left and Detained are set by hand with date and reason; TC issued only by the TC flow (P41); Alumni only at year end (P42) (BR-12-09). Back to Active in the same year restores the enrolment if a seat is free.
- Admission number never reused; old numbers accepted if unique; school sequence continues after the highest.
- Name, date of birth and gender change only through an approved correction with a document (BR-12-04); approval by Principal or Trustee Owner (SRS perm); after approval a warning lists certificates and ID cards that carry the old value.
- Sibling link by guardian mobile; one mobile one family; moving a child needs a reason (US-12-05).
- Duplicate warning: same first name, surname, date of birth in the school; second save adds anyway and is logged (US-12-01).
- Division full: refused with "<division> is full (<capacity>)" (BR-13-05); move only inside the same class and year (BR-13-06).
- Roll numbers: rules alphabetical by first name, alphabetical by surname, boys first, girls first, by admission number (FR-13-11). Locked division is never renumbered; a joiner gets the next number at the end; a leaver's number stays unused (BR-13-03). All divisions of a class must be unlocked before balancing (BR-13-04).
- Balance by gender, and by last year's final percentage when it exists; gender only for new students (SRS open point, applied value in section 10).
- Bulk division change has an effective date inside the year; marks and attendance before it stay with the old division (BR-13-07).
- Opening fee dues are not imported here (BR-13-08).
- Teachers never see Aadhaar, income or category; parent mobile is masked for them (BR-12-08).

## 5. Import design (user answers 5 to 7, SRS FR-13-01 to 16)
1. Upload .xlsx or .csv, up to 5,000 rows; template download with instructions sheet; own headings mapped to system fields; required columns: the 8 required fields of section 3.1 (user answer 4): first name, surname, date of birth, gender, class, guardian name, guardian mobile (medium from the class).
2. The file is read into a holding area (staging). Nothing touches student records yet.
3. Check: every row is checked for required fields, dates, unknown class or division, full division, duplicates in the file and against existing students, mobile format, shared mobiles (notice: linked as sibling, not an error), admission number uniqueness, sensitive columns.
4. Fix: up to 50 error rows: the officer edits the wrong cells inline, one cell at a time, and the row is checked again. More than 50 error rows: inline edit is off; the officer downloads the error file (original file plus a column that explains each error) and uploads again (user answer 5).
5. Commit: the Import button is enabled only at 0 error rows; all students, families, guardians and enrolments are created in one transaction; a technical failure saves nothing and the job is Failed.
6. Sensitive columns (Aadhaar, category, religion, APAAR) are accepted only after the officer confirms "signed consent forms are held for every row"; one consent record per student, method signed form, with the confirming user and date (user answer 5b).
7. Draft is kept 7 days; the uploader or the Principal continues it; one open draft per school at a time.
8. History: file, date, user, rows, status; roll back within 24 hours (SRS suggested value) when no student of the job has fees, attendance or marks.
9. Photos: .zip of JPG or PNG, 2 MB each, named by admission number; preview matched, not matched, rejected, still without photo; replace existing by default.

## 6. Downstream (who uses this flow's output)
| Consumer | Uses | SRS phase |
|---|---|---|
| Admission (Flow 10) | Adds students into this master; RTE flag, siblings, documents list | 14, 15 |
| ID cards, certificates (flow 10b is **out of scope for now**, user 2026-10-18; Transfer Certificate stays in flow 16) | Name, photo, DOB in words, admission no., class | 16, 41 |
| Fees | Student, class, division, category, RTE, sibling family, services | 17, 18, 19, 22 |
| Attendance | Division, roll number, status, class teacher | 26, 27, 28 |
| Exams, results, report cards | Roll number, subject choices, division | 36 to 40 |
| TC and no-dues | Status, admission number, documents | 41 |
| Promotion and rollover | Enrolment history, Detained, divisions with capacity | 42 |
| Transport, library, hostel, health | Student, family, address, medical alert | 44, 47, 54, 55 |
| Parent and student apps | Primary contact mobile, family, children, division | 24, 33, 34 |
| UDISE+ and compliance reports | PEN, APAAR, category, CWSN, RTE, gender, DOB | 61, 62 |
| Setup checklist (Flow 8) | Unplaced students, unlocked divisions | 11 |
| Timetable, allocation (Flow 7) | Subject choices, division strength | 9, 10 |

## 7. Documents checklist
Birth certificate (always), passport photo (always), Aadhaar card (only if consent given), previous school TC / LC (joined from another school), caste certificate (category SC, ST, OBC), income certificate (EWS or RTE), disability (CWSN) certificate (CWSN set). Format PDF, JPG, PNG, up to 5 MB (SRS suggested, configurable). Status Missing, Uploaded to verify, Verified; verified by the Administrative Officer against the original; Replace keeps the old version. Catalogue extras (address proof, marksheet, medical record) are not in the SRS list and are not required here; see point 11.3.

## 8. Notifications (SRS)
| Event | To | Channel | Text |
|---|---|---|---|
| Missing documents reminder | Parent | App, WhatsApp | "Please submit these documents for <student>: <list>." |
| Correction raised | Principal | App | "Correction request for <student>: <field> from <old> to <new>. Please review." |
| Correction decided | Administrative Officer, Parent | App, WhatsApp | "The <field> of <student> has been corrected to <new>." / "The correction request was not approved: <reason>." |
| Primary contact changed | Parent (old and new number) | SMS | "The primary contact for <student> at <school> is now <name>." |
| Status changed | Class teacher | App | "<student> of <class> is marked <status> from <date>." |
| Import finished or failed | Administrative Officer | App | "Import of <file> finished: <n> students imported." / "...failed. Nothing was saved." |
| Roll list ready | Class teacher | App | "Roll numbers for <division> are ready. Please check and confirm the list." |
| Division changed | Class teachers, Parent | App, WhatsApp | per SRS; parent message only when the Parent app is live (point 11.4) |

## 9. Legal and compliance (India)
- DPDP Act 2023: children's data needs verifiable parental consent, purpose limits and withdrawal; consent record per purpose with wording version; withdrawal removes the stored Aadhaar and is logged. Confirm retention and wording with a legal adviser (SRS open question; consent wording text is open, point 11.5).
- Aadhaar: never shown in full, never exported; encrypted at rest (SRS FR-12-05). Aadhaar Act: collection only with consent and purpose.
- UDISE+: PEN (11 digits), CWSN, category, religion, mother tongue, gender and date of birth are the student fields; each is collected once here.
- APAAR: 12 digits, consent based; status Generated, Consent pending, Not started.
- RTE Act: RTE flag and entry class; income certificate; the 25% quota and lottery import belong to Flow 10.
- Name and date of birth follow the birth certificate and need a document and approval to change (general register rule).

## 10. Decisions
User answers 2026-10-10:
1. Fields: SRS list plus current and permanent addresses; catalogue sections that belong to later modules are collected there, named in the brief.
2. Statuses: SRS list (Active, Left, TC issued, Alumni, Detained). Applicant stays in Flow 10.
3. Guardians: up to 4 plus a separate authorised pick-up persons list.
4. Required on Add student and import (same 8): first name, surname, date of birth, gender, class, medium (prefilled), guardian name, guardian mobile.
5. Import: all-or-nothing commit, but through a holding area with inline fix for up to 50 error rows; more errors force a corrected file (answer asked for research: SRS FL-13-01 already has a dry run, we added inline edit and the 50 row limit); sensitive columns allowed with a consent confirmation step.
6. Draft of an uncommitted import kept 7 days; uploader and Principal; one draft per school.
7. One roll number rule per school (setting); Principal approves unlock after exams started; Coordinator may pick another rule for one class when applying.
8. Elective choices: Subjects tab on the student profile; import takes optional columns.
SRS applied as written (user may change): gender change goes through the same correction request; Trustee Owner or Principal approves; roll back within 24 hours; balance by last year's final percentage; parent message for division change only when the Parent app is live; photo size 2 MB; document size 5 MB; page size 25.

## 11. Open, non-blocking
1. Gender list: SRS names no values; UDISE+ student gender uses Male, Female, Transgender. Draw Male, Female, Other until the user confirms.
2. Guardian relation list is marked "to be confirmed" in the SRS; drawn as Father, Mother, Guardian, Grandparent, Uncle / aunt.
3. Extra documents from the catalogue (address proof, previous marksheet, medical record, parents' ID proof) are not in the SRS required list.
4. Parent message for division and roll changes before the Parent app exists: not sent in this flow.
5. Consent wording in English and Gujarati is a Trust text still to be written (SRS open).
6. Student Excel formats of 5 pilot schools are still to be studied; template columns may change.
7. Mixed-division electives (Flow 7 open point) depend on the Subjects tab here.
8. The "Long absence" option of the prototype is not a status; attendance (P26) will flag it.

## 12. Screens to draw (screen docs 1 to 17)
1 Students list. 2 Add student. 3 Student profile (Overview). 4 Family tab with Add guardian drawer and pick-up persons. 5 Documents tab. 6 Subjects tab (elective choices). 7 Enrolment history tab. 8 Corrections tab with Request correction. 9 Approvals: record corrections. 10 Change status. 11 Record consent. 12 Families list. 13 My class (Class teacher). 14 Import wizard (upload, mapping, check and fix, result). 15 Import history. 16 Divisions and roll numbers (with place, rule, lock, balance preview, bulk division change). 17 Photo bulk upload.

## 13. Build decisions and open questions (build started 2026-10-18)
Decisions taken while building. Each is provisional until the design partner or the user says otherwise. Anything the brief did not decide is marked QUESTION and built with the stated default.

| # | Decision (built) |
|---|---|
| D1 | **Who may do what** (code: `studentAccess` in `src/mock/studentService.ts`). Principal and Administrative Officer: add, edit, consent, documents (upload and verify), status, move, place, import, raise corrections. Only the Principal and a Trustee **Owner** approve corrections, and never their own request. Vice Principal, Section Head and Coordinator: view the whole school (with identifiers); a Coordinator also places, balances, applies a roll rule and locks inside the classes of the leader scope. Receptionist and Admission Counsellor ("office staff"): view and upload papers; they do not see category, religion, Aadhaar last 4 or the full parent mobile. Class teacher (class or co-class teacher in Teacher allocation today): only their own divisions, mobile masked, no category, religion, Aadhaar or income. Trustee Full access, Approver and View only: read only. Everyone else: no access. |
| D2 | **Enrolment per year.** A student has one record for life and one enrolment per academic year. Students are added to the **Current** year. `division.enrolled` and `school.counts.students` are recomputed by `recount()` after every change, so Classes, Allocation, the timetable and billing stay true. A Detained student keeps the seat; Left, TC issued and Alumni free it. |
| D3 | **Sensitive fields.** Aadhaar is stored as the last 4 digits only (a real backend encrypts the full number). Aadhaar, category, religion and APAAR ID can be saved only while an active consent record for that purpose exists; withdrawing consent clears the stored value and is logged. Nothing here shows or exports a full Aadhaar. |
| D4 | **Corrections.** Name, date of birth and gender change only through a correction with a document, approved by someone other than the maker. Where it is approved: the screen "Record corrections" in this flow, until the shared Approvals inbox exists (Flow 11 / before 11). After approval the profile warns that certificates and ID cards carrying the old value must be reissued (they are out of scope now). |
| D5 | **Roll numbers.** One rule per school (`rollSettings`), a Coordinator may pick another rule for one class when applying. A locked division is never renumbered; a joiner gets the next number at the end and a leaver's number stays unused (`nextRoll`). All divisions of a class must be unlocked before balancing. "Unlock after exams started needs the Principal" is built as: unlocking always needs a reason (min 5 characters) and is logged; there are no exams yet, so there is no extra approval step. |
| D6 | **Import.** The file is read in the browser (CSV or .xlsx) and sent as headings and rows; the mock keeps them as a Draft (`importJobs`, 7 days, one open draft per school, uploader or Principal continues). Commit creates students, families, guardians and enrolments together or nothing. Roll back within 24 hours when no student of the job has anything recorded against them (later flows add the checks; today the check is that no student of the job was edited after the import). Sensitive columns need the consent confirmation and create one consent record per student (method signed form). |
| D7 | **Photos.** The .zip is opened in the browser (central directory read by hand, no new library); only file names and sizes go to the server, which matches them to admission numbers. The demo stores the name, not the image. |
| D8 | **Notifications** of section 8 are written to the message outbox (SMS or WhatsApp) where a phone number is the target; "App" notifications have no inbox yet, so only the security event log shows them. |
| D9 | **Setup checklist (Flow 8).** No new step: the ten steps stay. Unplaced students and unlocked divisions are shown on the Divisions page only. |
| D10 | **Routes.** `/schools/:schoolId/students`, `/students/new`, `/students/:studentId`, `/students/corrections`, `/students/import`, `/students/imports`, `/students/photos`, `/families`, `/divisions`, `/my-class`; menu redirects `/school/students|families|divisions|my-class|corrections`. A trustee opens Students from a school (the menu item opens the Schools list). |

QUESTIONs (defaults built, none blocks):
- Q1 Office staff mapping: Receptionist and Admission Counsellor are treated as "office staff". Confirm which designations the school means.
- Q2 May a Vice Principal edit students? Built as view only, as the brief's table says.
- Q3 Should a Detained student keep the same division and roll number? Built: yes, same division and roll.
- Q4 Teacher "My class" shows the parent mobile masked; should a class teacher see it in full for calling parents? Built masked (BR-12-08).
- QB1 Joiner roll number. A student who joins a division that already has roll numbers (place, move, import, balance) gets the next number at the end; a division with no numbers yet gives none until a rule is applied. Applying a rule renumbers everyone unless the division is locked. Confirm this is what schools expect.
- QB2 Moves are not future dated. A single move and a bulk change take effect on a date between the year start and today; planning a move for a later date is not built. A move does not pin the student unless "Keep in this division when divisions are balanced" is ticked.
- QB3 Balance divisions works by gender and class size only. The brief mentions last year's percentage, but no result data exists yet, so the preview says "by gender" and `basis` stays `gender`.
- QB4 Who sets the school's rule. A Coordinator may apply another rule to one class (inside their classes); only the Principal and the Administrative Officer can tick "Use this rule for all classes from now on".
- QB5 My class report. "Report a problem" is stored on the division (the Coordinator sees it as a badge and note on Divisions and roll numbers) and written to the event log; there is no inbox for it yet. Confirm and Report are for the class teacher of that division only.
- QB6 Import: Division is an optional column. A student without a division stays "Not in a division yet" and is placed on Divisions and roll numbers. A student already in the school (same name and date of birth) is an error row, fixable or left out with "Leave out this row".
- QB7 Import: a student with no address gets empty address lines (city and state from the school). The admission year is the calendar year of the import day. A rolled-back import retires its admission numbers (BR-12-02); a photo upload cannot be rolled back.
- QB8 Roll back check. An import can be rolled back for 24 hours unless a student of it was changed after the import (status, a correction, papers or consent added). Later flows (fees, attendance, marks) must add their own checks to `rollBackReason` in `src/mock/importService.ts`.
- QB9 Photos match by admission number ignoring case and punctuation (`BOP/2026/0101`, `BOP-2026-0101` and `bop20260101` are the same). Zip files above 200 MB are refused with the advice to split by class; zip64 is not read.
- QA1 Gender and school intake. A boys-only school refuses a girl and a girls-only school refuses a boy (`GENDER_NOT_ALLOWED`); "Other" is accepted by every school. Confirm.
- QA2 Consent method "In the Parent app" is shown but disabled (`APP_NOT_LIVE`) until the Parent app exists; only "Signed form" with the scan can be recorded.
- QA3 Who opens Record corrections. Built: roles that edit students (Principal, Administrative Officer) and all trustees can open it; only the Principal and an Owner trustee can decide, and never their own request. A Vice Principal, Section Head or Coordinator gets `NOT_ALLOWED`. Confirm whether they should see the list.
- QA4 Guardians and families. The primary contact cannot be removed or unticked (`PRIMARY_REQUIRED`); make another guardian primary first. Removing a guardian is allowed for any other guardian and is logged. Move to another family needs a guardian mobile of a family that already has a child in this school; a family left with no student is deleted with its guardians and pick-up persons. Pick-up persons are limited to 6. Confirm these limits.
- QA5 A paper marked "Not matching the original" goes back to Missing and the old file is dropped; the remark is kept in the event log and the reply but not on the document row (brief 7 says remark and back to Missing). Confirm whether the remark must stay visible on the Documents tab.
- QA6 Possible duplicate means the same first name, surname and date of birth in the school. The warning shows while typing; one more Save adds the student anyway.
- QA7 Closed year. When the Current year is closed and no new Current year exists, the student screens show the latest Closed year, read-only, with the reason line. Adding or changing records waits for a new Current year.
- QA8 Name, date of birth and gender are never edited directly; the only way is a correction with a document and a second person's approval. Medium can be changed in Edit (it does not move the student to another division).

## 14. API contract (mock mirrors REST; `VITE_API_MODE=http` stays possible)
Written by the two builders while building: **14A Students, families, corrections** and **14B Divisions, roll numbers, My class, import, photos**. Each paragraph names method, path, body, result and error codes, copied from the handlers (never from memory).

### 14A Students, families, corrections
Copied from `src/mock/handlers/students.ts`, `families.ts`, `corrections.ts` and the types in `src/api/dto/students.ts`. Every call needs a session. Common errors: 400 `VALIDATION_ERROR` (with `fields`, a dotted path such as `guardians.1.mobile`), 403 `NOT_ALLOWED` (the role may not do this; `READ_ONLY` for a read-only trustee), 403 `SCHOOL_ARCHIVED`, `SCHOOL_SUSPENDED` or `PAYMENT_NEEDED` on every write, 404 (school, student, guardian, consent or request not found, also for a student the role may not see). Writes in a Closed year give 403 `YEAR_CLOSED`; no Current year gives 400 `NO_YEAR`. Full DTO types are in the dto file; below only what a caller must know.

**Students**
- `GET /schools/:id/students`: query `q` (search runs from 3 letters: name, admission number, parent mobile; office staff need the full 10 digits), `classId`, `divisionId`, `status` (`active` default, `detained`, `left`, `tc_issued`, `alumni`, `all`), `gender`, `category` (ignored for roles without identifiers), `rte` and `cwsn` (`yes` or `no`), `focus` (`missing_docs`, `apaar`, `no_division`), `page`, `pageSize` (default 25, up to 100). Returns `StudentListDto`: `items`, `total`, `counts` (`active`, `girls`, `boys`, `missingDocs`, `apaarPending`, `withoutDivision`), `classes` (with divisions and seats left, for the filters), `identifiers`, `can {add, import, viewFamilies}`, `readOnlyReason`. A class teacher gets only their own divisions. 403 `NOT_ALLOWED` without student access.
- `GET /schools/:id/student-summary`: returns `StudentsSummaryDto` (`students`, `families`, `withoutDivision`, `missingDocs`, `pendingCorrections`, `canView`) for the School profile card. Never an error for a role without access: `canView` is false.
- `GET /schools/:id/students/options`: returns `StudentOptionsDto` (`year`, `classes` with divisions and `seatsLeft`, `nextAdmissionNo`, `wordingVersion`, `intake`, `readOnlyReason`). 403 `NOT_ALLOWED`.
- `GET /schools/:id/students/check`: query `mobile`, `firstName`, `lastName`, `dob`, `classId`. Asked while typing, never cached. Returns `StudentCheckDto`: `sibling` (family that owns the mobile, with its children), `duplicate` (same name and date of birth), `ageWarning` (age two or more years from the usual age of the class). Needs edit rights, else 403 `NOT_ALLOWED`.
- `POST /schools/:id/students`: body `AddStudentRequest` (`firstName`, `middleName?`, `lastName`, `gender`, `dob`, `classId`, `divisionId?` (empty: assign later), `medium`, `joinedOn`, `admissionNo?` (empty: next number), `guardians` 1 to 4 with exactly one `primary`, `currentAddress`, `permanentAddress` or null, optional `category`, `religion`, `cwsn`, `bpl`, `rte`, `medicalAlert`, `aadhaar`, `pen`, `apaarId`, `consent {method, date, scanName}`, `confirmDuplicate`). Creates the student, the family or sibling link, the guardians and the enrolment of the Current year together. Returns `AddStudentResultDto` (`id`, `admissionNo`, `name`, `linkedToFamily`, `familyName`). Errors: 400 `GENDER_NOT_ALLOWED`, `DIVISION_FULL`, `ADMISSION_TAKEN`, `MOBILE_IN_USE` (on `guardians.N.mobile`, the number of another family), `GUARDIAN_LIMIT`, `CONSENT_NEEDED` (fields name each sensitive value that has no consent); 409 `POSSIBLE_DUPLICATE` (`details` has `studentId`, `name`, `admissionNo`; send again with `confirmDuplicate: true`).
- `GET /schools/:id/students/:sid`: returns `StudentDto` (identity, class, enrolment, guardians' names, consents, `pendingCorrections`, `docs {present,total}`, `identifiersHidden`, `can {...}`, `readOnlyReason`, `yearReason`). Aadhaar comes as `XXXX XXXX 1234`; category, religion, Aadhaar and APAAR ID are empty for roles without identifiers.
- `PATCH /schools/:id/students/:sid`: body `EditStudentRequest` (everything except name, date of birth, gender and admission number; `aadhaar` empty keeps the stored value; an empty `category` or `religion` clears it). Returns `StudentDto`. 400 `CONSENT_NEEDED` (a new or changed sensitive value without active consent), `STUDENT_CLOSED` (TC issued or Alumni).
- `POST /schools/:id/students/:sid/status`: body `StatusRequest` (`status` `active`, `left` or `detained`; `date`; `reason`). Updates the enrolment of the Current year and the seat counts. Returns `StudentDto`. 400 `SAME_STATUS`, `DATE_OUTSIDE_YEAR`, `DIVISION_FULL` (back to Active with no seat), `STATUS_FIXED` (TC issued, Alumni).
- `GET /schools/:id/students/:sid/enrolments`: returns `EnrolmentHistoryDto` (`items` newest year first, each with `spells` of divisions and `readOnly` for Closed years; `canMove`).

**Consent**
- `POST /schools/:id/students/:sid/consents`: body `ConsentRequest` (`purposes` of `aadhaar`, `category`, `religion`, `apaar`; `guardianId`; `method`; `date`; `scanName`, needed for `signed_form`). Returns `StudentDto`. 400 `APP_NOT_LIVE` (method `app`), `ALREADY_RECORDED`.
- `POST /schools/:id/students/:sid/consents/:cid/withdraw`: no body. Clears the stored value of that purpose and logs the withdrawal without numbers. Returns `StudentDto`. 400 `ALREADY_WITHDRAWN`.

**Documents** (`/schools/:id/students/:sid/...`)
- `GET .../documents`: returns `StudentDocumentsDto` (`items` with `status` `missing`, `uploaded` or `verified`, `required`, `why`, version and who and when; `missing`; `can {upload, verify, remind}`; `uploadReason`, `verifyReason`).
- `POST .../documents`: body `DocUploadRequest` (`type`, `fileName`, `size`). PDF, JPG or PNG up to 5 MB. A new upload over an old one keeps the old as a previous version. Returns `StudentDocumentsDto`. 400 `FILE_INVALID`, `DOC_NOT_NEEDED`.
- `POST .../documents/review`: body `DocReviewRequest` (`type`, `decision` `verify` or `not_matching`, `remark` needed for `not_matching`). Verify is for the Administrative Officer and Principal. Returns `StudentDocumentsDto`. 400 `DOC_MISSING`, `ALREADY_VERIFIED`. Built choice: a Not matching paper is removed (back to Missing) and the remark goes to the log and the reply only (see QUESTION QA5).
- `POST .../documents/remind`: no body. WhatsApp to the primary guardian listing the missing papers. Returns `{sentTo, count}`. 400 `NOTHING_MISSING`, `NO_GUARDIAN`.

**Subjects**
- `GET .../subjects`: returns `StudentSubjectsDto` (`compulsory`, `groups` with `chooseN`, `options`, `chosen`; `notChosen`; `can.edit`; `reason`; `warning`).
- `PUT .../subjects`: body `SubjectsRequest` (`choices: [{groupId, subjectIds}]`). Returns `StudentSubjectsDto`, with `warning` set when a timetable of the year is published. 400 `CHOICE_COUNT` (field `choices.N`), `NOT_IN_GROUP`, `GROUP_NOT_FOUND`, `STUDENT_LEFT`.

**Corrections**
- `GET .../corrections`: returns `StudentCorrectionsDto` (`items`, `can.request`, `reason`).
- `POST .../corrections`: body `CorrectionRequest` (`field` of `firstName`, `middleName`, `lastName`, `dob`, `gender`; `newValue`; `reason` 5 to 200 characters; `documentName`, `documentSize`). Returns `StudentCorrectionsDto`. 400 `CORRECTION_PENDING` (one pending request per field), `NO_CHANGE`. The Principal is told through the event log.
- `GET /schools/:id/student-corrections`: query `tab` (`pending` default, or `decided`), `page`. Returns `CorrectionInboxDto` (`items`, `total`, `counts`, `can.decide`, `readOnlyReason`, `issuedWarning` always null for now). Needs a role that edits or approves, or a trustee; others get 403 `NOT_ALLOWED`.
- `POST /schools/:id/student-corrections/:cid/decision`: body `DecisionRequest` (`decision` `approve` or `reject`; `reason` required for reject). Approve writes the new value to the student and tells the parent by WhatsApp. Returns `StudentCorrectionDto`. 403 `OWNER_ONLY` (a trustee who is not an Owner), `NOT_ALLOWED` (role), `SELF_APPROVAL` (the maker); 400 `ALREADY_DECIDED`.

**Families**
- `GET /schools/:id/families`: query `q` (from 3 letters: family, guardian or child name, admission number, mobile), `page`. Returns `FamilyListDto` (`items` with guardians primary first, children and address; `counts {families, multiple, guardians}`; `identifiers`). Mobiles are masked for roles without identifiers.
- `GET .../students/:sid/family`: returns `FamilyTabDto` (`guardians`, `siblings`, `address`, `pickupPersons`, `maxGuardians` 4, `maxPickup` 6, `can`, `addGuardianReason`, `addPickupReason`, `readOnlyReason`).
- `POST .../guardians` and `PATCH .../guardians/:gid`: body `GuardianInput`. Ticking `primary` moves the primary tag; changing the primary sends an SMS to the old and the new number. Returns `FamilyTabDto`. 400 `GUARDIAN_LIMIT` (add), `MOBILE_IN_USE` (same family or another family), `PRIMARY_REQUIRED` (an edit that unticks the only primary).
- `DELETE .../guardians/:gid`: returns `FamilyTabDto`. 400 `PRIMARY_REQUIRED` for the primary contact.
- `POST .../pickup-persons`: body `PickupInput` (`name`, `relation`, `mobile`, `idProof`, `validTill` after today, `photoName?`). `DELETE .../pickup-persons/:pid`. Both return `FamilyTabDto`. 400 `PICKUP_LIMIT`.
- `POST .../move-family`: body `MoveFamilyRequest` (`mobile` of a guardian of the other family, `reason`). A family left with no student is deleted with its guardians. Returns `FamilyTabDto`. 400 `FAMILY_NOT_FOUND`, `SAME_FAMILY`.

### 14B Divisions, roll numbers, My class, import, photos
_Written by agent B from `src/mock/handlers/placement.ts` and `studentImport.ts`. Errors come back as `{ code, message, fields? }`; `fields` names the input (for example `reason`, `effective`). Every route needs a signed-in person; "refused" below means HTTP 403/400 with the code shown. Year-scoped routes sit under `/schools/:id/years/:yearId/placement`; a Closed year is read only (code `YEAR_CLOSED`), a suspended, archived or unpaid school is frozen (`SCHOOL_SUSPENDED`, `SCHOOL_ARCHIVED`, `SCHOOL_PAYMENT_NEEDED`), a read-only role gets `READ_ONLY`, and a class outside a Coordinator's scope gets `OUT_OF_SCOPE`._

**Divisions and roll numbers (screen 16)** (types in `src/api/dto/placement.ts`, rules in `src/lib/validationPlacement.ts`)

| Method and path | Body | Result | Errors |
|---|---|---|---|
| GET `/placement` | none | `PlacementDto`: year, school roll rule, one row per class (divisions, students, unplaced, unlocked, canPlace), totals, `can`, `readOnlyReason` | `NOT_ALLOWED` (Teacher and roles without Students) |
| GET `/placement/classes/:classId` | none | `PlacementClassDetailDto`: division cards (strength, boys, girls, class teacher, lock, confirmation, problem, students with roll and pin), unplaced list, `can`, `reasons` for Place, Balance, Apply and Bulk | `NOT_FOUND` |
| POST `/placement/place` | `{ classId }` | `{ message, count }` ("6 students placed in the least-full divisions") | `NO_DIVISIONS`, `NOTHING_TO_PLACE`, `DIVISION_FULL` |
| POST `/placement/move` | `{ enrolmentId, divisionId, reason?, pin? }` | `{ message, count }` | `OTHER_CLASS`, `SAME_DIVISION`, `NOT_ACTIVE`, `DIVISION_FULL` ("6-A is full (40)"), `REASON_REQUIRED` (field `reason`; needed when the student is in a division now) |
| POST `/placement/bulk-move` | `{ fromDivisionId, enrolmentIds[], divisionId, effective, reason }` | `{ message, count }` | `OTHER_CLASS`, `SAME_DIVISION`, `DATE_OUTSIDE_YEAR`, `DATE_IN_FUTURE`, `DATE_BEFORE_JOIN`, `NOT_IN_DIVISION`, `DIVISION_FULL`, `VALIDATION_ERROR` |
| POST `/placement/pin` | `{ enrolmentId, pinned }` | `{ message, count }` | `NOT_PLACED` |
| POST `/placement/balance/preview` | `{ classId }` | `BalancePreviewDto`: basis (always `gender`), before and after per division, moves, pinned count, note | `ONE_DIVISION`, `UNLOCK_FIRST` ("Unlock every division in Class 9 before balancing"), `NOTHING_TO_BALANCE` |
| POST `/placement/balance` | `{ classId }` | `{ message, count }` | the preview errors and `ALREADY_BALANCED` |
| POST `/placement/roll` | `{ classId, rule?, makeDefault? }` | `RollApplyResultDto` (`message`, `count`, `divisions`, `skippedLocked`) | `ALL_LOCKED` ("All divisions are locked. Unlock one to renumber."), `NOTHING_TO_NUMBER`, `NOT_ALLOWED` (`makeDefault` is for the Principal and the Administrative Officer) |
| POST `/placement/divisions/:divisionId/lock` | none | `{ message, count }` | `ALREADY_LOCKED`, `ROLLS_MISSING` ("Apply roll numbers before locking.") |
| POST `/placement/divisions/:divisionId/unlock` | `{ reason }` (5 to 200 characters) | `{ message, count }` | `NOT_LOCKED`, `VALIDATION_ERROR` |

**My class (screen 13)**

| Method and path | Body | Result | Errors |
|---|---|---|---|
| GET `/schools/:id/my-class` | none | `MyClassDto`: `isClassTeacher`, the teacher's divisions with students (roll, name, date of birth, guardians, alert, status; no private data) | `NOT_ALLOWED` |
| POST `/schools/:id/my-class/divisions/:divisionId/confirm` | none | `{ message: "Confirmed by <name>", count }` | `NOT_CLASS_TEACHER`, `ROLLS_MISSING` |
| POST `/schools/:id/my-class/divisions/:divisionId/report` | `{ note }` (5 to 300 characters) | `{ message: "Your note was sent to the Coordinator.", count }` | `NOT_CLASS_TEACHER`, `VALIDATION_ERROR` |

**Import (screens 14 and 15)** (paths under `/schools/:id/students`; types in `src/api/dto/studentImport.ts`; the Principal and the Administrative Officer import, every role that can view students may read state and history; Owner and View only get `READ_ONLY`)

| Method and path | Body | Result | Errors |
|---|---|---|---|
| GET `/import` | none | `ImportStateDto`: Current year name, open draft summary, `can.import`, `readOnlyReason` | `NOT_ALLOWED` |
| POST `/import/drafts` | `{ fileName, headers[], rows[][] }` | `ImportDraftDto`: guessed mapping, missing required fields, sample rows, `needsConsent`, expiry (7 days) | `NO_CURRENT_YEAR`, `FILE_TYPE`, `NO_ROWS`, `TOO_MANY_ROWS` (5,000), `DRAFT_EXISTS` |
| GET `/import/drafts/:jobId` | none | `ImportDraftDto` | `NOT_FOUND` (also after 7 days), `DRAFT_NOT_YOURS` |
| DELETE `/import/drafts/:jobId` | none | `{ ok: true }` | `NOT_FOUND`, `DRAFT_NOT_YOURS` |
| PUT `/import/drafts/:jobId/mapping` | `{ mapping: { <field>: <column index> or null } }` | `ImportDraftDto` (consent confirmation is cleared) | `MAPPING_INCOMPLETE`, `COLUMN_USED`, `COLUMN_UNKNOWN`, `FIELD_UNKNOWN` |
| POST `/import/drafts/:jobId/consent` | `{ confirmed }` | `ImportDraftDto` | `MAPPING_INCOMPLETE` |
| GET `/import/drafts/:jobId/check?filter=errors|notices|all&page&pageSize` | none | `ImportCheckDto`: summary (total, valid, errors, notices, inlineFix, needsConsent, consentConfirmed, canImport, importReason), mapped fields, one page of rows with problems | `MAPPING_INCOMPLETE` |
| PATCH `/import/drafts/:jobId/rows/:row` | `{ field, value }` | `FixCellDto` (the row checked again, new summary) | `INLINE_OFF` (more than 50 error rows), `COLUMN_MISSING`, `NOT_FOUND` |
| DELETE `/import/drafts/:jobId/rows/:row` | none | `FixCellDto` (row left out of the file) | `INLINE_OFF`, `NOT_FOUND` |
| GET `/import/drafts/:jobId/error-file` | none | `{ fileName, csv }`: the file with a Problem column | `NOT_FOUND` |
| POST `/import/drafts/:jobId/commit` | none | `ImportResultDto { jobId, fileName, imported, linked, message }` ("6 students imported. 2 linked to existing families.") | `HAS_ERRORS` ("3 rows have errors. Fix them to import."), `CONSENT_NEEDED`, `NOTHING_TO_IMPORT`, `NO_CURRENT_YEAR`, `IMPORT_FAILED` (HTTP 500 "The import failed. Nothing was saved."; the job becomes Failed) |
| GET `/imports` | none | `ImportHistoryDto`: jobs newest first (type, status, rows, imported, linked, run by, times, `rollBack { allowed, reason, until }`, `canContinue`) | `NOT_ALLOWED` |
| POST `/imports/:jobId/rollback` | none | `{ message, removed }` | `NOT_FOUND`, `CANNOT_ROLL_BACK` ("This import cannot be rolled back because it finished more than 24 hours ago.") |

**Photos (screen 17)** (Principal and Administrative Officer; the browser reads the zip and sends only names and sizes)

| Method and path | Body | Result | Errors |
|---|---|---|---|
| POST `/schools/:id/students/photos/check` | `{ zipName, files: [{ name, size }], replaceExisting }` | `PhotoPreviewDto`: matched (file, admission number, student, class, action add, replace or keep), not matched, rejected (JPG or PNG, up to 2 MB, not empty), students still without a photo | `VALIDATION_ERROR` (no files), `NOT_ALLOWED`, `READ_ONLY` |
| POST `/schools/:id/students/photos` | the same body | `PhotoResultDto { jobId, added, replaced, kept, notMatched, rejected, withoutPhoto[], message }` ("2 photos added"); a photo job is written to the import history and cannot be rolled back | the same |

## 15. Sources
SRS Phase 12 (US-12-01 to 14, FL-12-01 to 06, FR-12-01 to 16, BR-12-01 to 10) and Phase 13 (US-13-01 to 13, FL-13-01 to 05, FR-13-01 to 16, BR-13-01 to 08); `docs/reference/student-data-fields.md`; Flow 4 brief (admission number format, leaders); Flow 5, 6, 7 briefs (staff, divisions and capacity, class teachers, elective groups); user answers 2026-10-10.
