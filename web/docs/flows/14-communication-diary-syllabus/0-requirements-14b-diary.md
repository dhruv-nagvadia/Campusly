# Flow 14b: Homework, classwork, notes to parents and behaviour log (SRS Phase 30): requirements brief

Written 2026-10-20. Sources: SRS Phase 30 (20 stories US-30-01 to 20, 3 flows read of the exported text, 18 FR, 12 BR, data, validations, notifications, permissions, screens, 12 open questions), the lines about homework and notes in Phases 12, 13, 21, 29, 31, 32, 33, 34, 39, 55, 56 and 68 as quoted by Phase 30 itself, the Flow 6, 7, 9, 11 and 13 briefs, `docs/reference/{roles-and-approvals,data-dictionary,release8-feature-map,design-partner-questions,demo-cast}.md`, `src/app/navigation.ts`, `src/domain/approvals.ts`, `src/mock/{db,services,attendanceNotify,attendanceService,onlineService,substitutionCore}.ts` and the student profile page of Flow 9. **Status: brief only. Nothing is built. Questions in section 13 wait for the user; the ones marked PARTNER also go on the design-partner list (section 16, not yet added to that file).**

Scope of this file: **Phase 30 only**: homework and classwork (posting, attachments, seen tracking, online submission and review, the Coordinator overview, the parent Diary), **personal notes to the guardians of one child** (writing, approval check, delivery, acknowledgement, reply thread, class teacher follow-up, withdrawal), the **behaviour log** built from sent notes and the notes on the **student page**. **Not here** (written by the other two Flow 14 briefs): circulars, chat and the notification service with quiet hours (Phase 29, **14a**), syllabus and lesson plans (Phase 31, **14c**). Dependencies on them are listed in section 5 and section 14.

How the SRS was read: the SRS text of Phase 30 was exported to a file for this session. **The exported "flows" block is cut off in the middle of FL-30-03** (three flows of an unknown number are present: Post homework or classwork, Parent and student submit online, Review submissions; the flows for notes, approval, acknowledgement and the class teacher follow-up are missing). The 20 stories, 18 requirements and 12 rules cover the same ground, and this brief is built from them; whether the lost flows hold any extra rule is asked in Q38. Numbers in this brief are SRS `no` values: **29 Circulars and chat, 30 Homework classwork and notes, 31 Lesson plans, 32 Teacher app v1, 33 Parent app v2, 34 Student app v1, 35 Staff app v1, 39 Report card remarks, 55 Infirmary, 56 Counselling, 68 AI insights**. Older rows in the Flow 7 notes and the data dictionary say "P29 homework": they mean Phase 30 (the first numbering of the SRS). Like Flow 13, the Teacher and Parent app screens are built here as **responsive web pages** (Teacher workspace, Parent workspace); the phone apps stay later (PROJECT_STATE open question 5).

Naming: a **homework** is one entry for one division and one subject (the SRS entity `homework`, one row per division); its **type** is Homework or Classwork. A **note** is one message about one child; a note written for three children is three notes. A **thread** is the replies under one note. The **Diary** is the parent's page (Homework and Notes). Code goes in `src/features/diary` (staff pages), `src/features/parentDiary` (parent pages), pure rules in `src/domain/diary.ts`, server logic in `src/mock/diaryHomeworkService.ts` and `src/mock/diaryNotesService.ts`, handlers in `src/mock/handlers/diary.ts`. These names are proposals for the build session.

## 1. Purpose and roles
Let a teacher give the same clear homework to every family of a division in under a minute, show parents exactly what was taught on a day they missed, collect and check online submissions where the school wants them, and let a teacher tell the guardians of **one** child about praise, a concern, behaviour or health, **in private**, with a check by a senior before a harsh note goes out, a read receipt, a reply thread without phone numbers, and a behaviour record that helps report card remarks (Phase 39) and is part of the child's record (Phase 12 student page).

| Role (our key) | Can do |
|---|---|
| Subject teacher (`teacher` with a subject allocation, Flow 7) | Post, edit and withdraw own homework and classwork for own division and subject pairs; review submissions of own homework; write notes for students of divisions where allocated (when the school rule allows); see, answer and withdraw own notes; sees parent mobile masked (Flow 9 D1) |
| Class teacher and co-class teacher (`teacher` with a class-teacher assignment, Flow 7) | All of the above for own pairs, plus read-only view of **every homework and every note about students of own division** by any teacher, the "Not seen in 2 days" list, record "Informed by phone", the families that have not opened the Diary, the behaviour log of the class; may write notes for any student of own division even when not allocated a subject there (the rule "All subject teachers" includes them); answer a thread when its writer has left (Q28) |
| Covering teacher for a day (Flow 13e `SubstitutionRecord`) | Post classwork and homework for the covered division and subject **for that date only** (BR-30-09); no notes (Q20) |
| Coordinator, Section Head, Vice Principal (leader record with a scope, Flow 4) | Homework overview for classes in scope; notes of classes in scope (read), **Check before sending** for notes that need approval (when named approver), withdraw a note, maintain templates (Coordinator), see the behaviour log; do not post homework |
| Principal | Sees everything; sets the Diary rules; approves or returns notes; withdraws a note; sees the behaviour log |
| Administrative Officer (the SRS "Office Staff with student rights") | Reads notes on the student page and the Notes tab; sets or clears **"Do not send notes"** on a guardian; sets the Diary rules together with the Principal (Q8 asks whether the AO may); never writes notes |
| Receptionist, Admission Counsellor, Accountant, Cashier, HR Executive, Department staff, Staff, Driver | Nothing in Phase 30 (no menu item, 403 `NOT_ALLOWED`) |
| Trustee (any level) | Homework overview counts only, read only; **no notes** (Q35) |
| Parent | Sees homework, classwork and notes of **own children only** (found by guardian mobile, as in Flows 12c and 13c); acknowledges and replies to notes; submits homework where online submission is on; cannot write a note (Q14) |
| Student | Own homework and submissions only; **never** notes (BR-30-01). Built in this release? **No: Q2** (the Student workspace and Phase 34 are not built) |
| System | Builds recipients, pre-fills "Missed in class", counts seen, releases notifications, lists notes not seen, derives behaviour points, locks everything of a Closed year |

## 2. Upstream (must exist)
| Need | From | Flow | Built? |
|---|---|---|---|
| Students, enrolment (class, division, status, status date, division spells), roll numbers, medical alert | Student records | 9 | yes: `StudentRecord`, `EnrolmentRecord`; roll list helper `rosterOf` in `src/mock/attendanceService.ts` and `src/mock/placementService.ts` |
| Guardians (name, relation, mobile, primary, "receives messages"), family | Student records | 9 | yes: `GuardianRecord`, `guardiansOf`, `isGuardianOf` in `src/mock/attendanceNotify.ts`. **Missing: a "Do not send notes" flag on a guardian** (new field, section 3.9, change to the Flow 9 Family tab, screen b19) |
| A parent finds own children by guardian mobile; the login's own child first | Parent workspace | 12c, 13c | yes: `childrenOfParent` in `src/mock/onlineService.ts`, parent shell and guard |
| Subject choices of electives (students who take an elective subject) | Student records | 9 | yes: `SubjectChoiceRecord` (used for the audience of an elective subject: Q19) |
| Subject allocations (who teaches which subject in which division from and to, part Whole / Theory / Practical), class teacher and co-class teacher per division | Allocation | 7 | yes: `SubjectAllocationRecord`, `ClassTeacherRecord`, `classTeacherOf`, `teachersOf` |
| Published timetable (period of a subject, for an optional "period" on classwork) | Timetable | 7 | yes: `publishedCells` in `src/mock/substitutionCore.ts` |
| Covering teacher of a period on a date | Substitution | 13e | yes: `SubstitutionRecord` (`status` Assigned, `cover` Teacher, `substituteId`); read by `diaryAccess` for BR-30-09 |
| Student attendance (daily register, period register) to show "Missed in class" | Attendance | 13b, 13f | yes: `AttendanceRegisterRecord` (exceptions only: A, L, H, LV), `AttendancePeriodRegisterRecord` |
| Academic year (Current is writable; Closed is read-only), terms, holidays, school days, class groups | Year, Calendar | 6 | yes: `src/domain/academic.ts`, `schoolDays` |
| Leader records with scope (Coordinator, Section Head, Vice Principal) and `canReadDivision` / `ClassKey` scope check | School leadership | 4, 13 | yes: `attendanceAccess`, `canReadDivision` in `src/mock/attendanceService.ts` (copied pattern) |
| Approvals engine: request, `approverIds`, `steps`, maker never approves, Principal as maker goes to a Trustee, inbox | Approvals | 11a, 13a | yes, but approver roles in the matrix are only `principal` and `trustee` (`ApproverRole` in `src/domain/approvals.ts`); a request can carry a list of `approverIds` (used for leave). **A note approval needs a person-level approver (a Coordinator, Section Head or Vice Principal): Q4** |
| Outbox (`sendMessage`, newest **30** only) and `logEvent` | Foundation | 1 | yes |
| Student profile page with tabs Overview, Family, Subjects, Enrolment history, Documents, Fees, Attendance, Corrections | Student records | 9 | yes. **There is no "Daily" tab and no student timeline** (the SRS names both): Q3 |
| Notification service (app, WhatsApp, SMS fallback, quiet hours of the branch) | Circulars and chat | 29 = **14a** | **no**. Today a message is an outbox line. Dependency on 14a, Q26 |
| Message credits, DLT templates, real WhatsApp and SMS | later | 17+ | no |
| Teacher app, Parent app, Student app, push, camera, microphone | apps | 17+ | no (web pages here) |

## 3. Data collected
All times are school local time (Flow 3 time zone). A date is `YYYY-MM-DD`; screens show `14 Oct 2026`. Every record carries school and academic year. Tables below are the SRS entities mapped to our mock; where the mock embeds rows (to stay under the 5 MB saved-database limit) it is said.

### 3.1 Diary rules (per school; SRS `note_rules` extended with the homework settings; one row, made on first read)
| Field | Format and limits | Default | Source |
|---|---|---|---|
| Who may write notes | All subject teachers, or Class teachers only | All subject teachers | SRS US-30-11, open 2 (Q6) |
| Categories that need approval before sending | tick: Behaviour, Academic, Health. Appreciation and General never | Behaviour only | SRS US-30-11, open 3 (Q7) |
| Approver | Leaders in scope of the class (Coordinator, Section Head), then Vice Principal, then Principal | scope leader first | SRS US-30-11, open 6 (Q4, Q5) |
| Not seen after N school days | whole days 1 to 10 | 2 | SRS data, open 9 (Q11) |
| Online submission from class | Class number 1 to 12, or Off | 6 | SRS data, BR-30-10, US-30-03 (Q17) |
| Classes expected to get homework (for the "No homework in 3 days" check) | from class N | Class 1 | proposed (Q18) |
| Homework items a day for a division | 1 to 20, or blank = no limit | blank | SRS US-30-07, open 10 (Q16) |
| "No homework" check after N working days | 1 to 10 | 3 | SRS US-30-07 |
| Students in one note | 1 to 30 | 10 | SRS valid ("configurable") |
| Attachments per homework | 1 to 10; file size MB 1 to 25; voice note seconds 15 to 300; allowed types | 5 files, 10 MB, 120 s, JPG PNG PDF | SRS valid ("configurable") |
| Submission files | up to 5 photos or 1 PDF, 10 MB each | as the SRS | SRS valid |
Audit: updated by and on; every change writes `logEvent` and applies to homework and notes created **after** the change (a note keeps the decision "needs approval" it was written under: `needsApproval` is copied onto the note). Only the Principal and the Administrative Officer save; others see the controls disabled with a reason line ("Only the Principal or the Administrative Officer can change these rules.").

### 3.2 Homework (SRS `homework`; one row per division)
| Field | Format and limits |
|---|---|
| Id, school, year, division, subject | `hw_...`; the pair must be one the author is allocated (or covers on that date), BR-30-09 |
| Type | `homework` or `classwork` |
| Title | required, 1 to 120 characters ("Give the homework a title") |
| Instructions | optional, up to 2,000 characters |
| Due date | `homework` only; today or later, inside the academic year ("Due date is in the past") |
| Taught on | `classwork` only: the day taught, today or up to 2 school days back (Q22); default today |
| Period | optional slot of the published timetable (classwork; makes "Missed in class" period-exact in period-wise mode) |
| Online submission | yes or no; the tick is offered only for classes from the rule above; copied from the form, then fixed once a submission exists |
| Attachments | up to the rule's limit; each `{ kind photo, pdf, voice or link, name, size, durationSec?, url? }`. **The mock keeps name, size and duration, never the file** (Q23). A link must start `http://` or `https://` |
| Posted by, at | person id, name, server time; `clientRequestId` (idempotency key) and `clientSubmittedAt` for the offline contract |
| Status | `Posted`, `Withdrawn`. "Edited" is a derived flag from `editedAt` (decision D5) |
| Student count | students who could see it when posted (the "38" in "Posted to 38 students") |
| Batch id | links the rows made in one "Post to 7-A and 7-B" step; shown, never edited together |
| Syllabus topic id | optional, reserved for 14c (not asked in this release) |
| History | append only `{ at, by, kind edit or withdraw, before { title, instructions, dueDate, attachments }, reason? }`; the old text is kept (US-30-19, FR-30-17) |
| Seen | compact list of `{ studentId, byGuardianId, at }` (SRS `homework_seen`), one per child (Q25) |

### 3.3 Submission (SRS `submissions`; one current row per student and homework, earlier uploads in `history`)
homework, student, **uploaded by** (`guardian` with guardian id, or `student`), files `{ name, size }` (up to 5 photos or 1 PDF, 10 MB each), submitted at, **late** (after the due date), status **Submitted, Reviewed, Redo asked**, remark (up to 200 characters), reviewed by and at, `history` of earlier uploads with their remark. A student with no row is shown **Not submitted** (the tag "Pending"). A submission is never deleted.

### 3.4 Student note (SRS `student_notes`; one row per student)
| Field | Format and limits |
|---|---|
| Id, school, year, student, division at writing | the student must have an Active or Detained enrolment in the division on the day (Flow 9 rules) |
| Written by (staff), at | person id, name, server time; `clientRequestId` |
| Category | Appreciation, Academic, Behaviour, Health, General (required) |
| Text | 8 to 1,000 characters ("Write the note") unless a voice note is attached; any script (English, Gujarati, Hindi) |
| Language | `en`, `gu`, `hi`, set by the writer or by the script of the text (the note is shown in the same script) |
| Voice note | optional `{ name, durationSec up to 120 }`, simulated (Q23) |
| `{n}` | replaced by the child's first name **when the note is created**; the stored text is the final text |
| Needs approval | copied from the rules at writing (category in the "needs approval" list) |
| Status | **Awaiting approval, Sent, Returned, Withdrawn** |
| Approval | approvals request id (`REQ-nnnn`), approved by and at; return reason (5 to 300 characters); withdraw reason (5 to 300 characters), withdrawn by and at |
| Sent at | the moment of status Sent (the day count for "not seen" starts here) |
| Batch id | links the notes made in one "Send to 3 students" step; internal only, never shown to a parent |
| Recipients | embedded `{ guardianId, channel app, whatsapp or sms, deliveredAt, readAt, status Delivered or Failed }` (SRS `note_recipients`). Built when the note is sent, from the guardians of the child less any with "Do not send notes" |
| Acknowledgements | embedded `{ guardianId, at, source button, reply or phone, recordedBy?, remark? }` (SRS `note_acknowledgements`); the first row makes the note "Seen" by the school (Q13); one row per guardian; never removed |
| Replies | embedded `{ id, side parent or teacher, personId or guardianId, name, text 1 to 1,000, sentAt, heldForQuietHours }` (SRS `note_replies`) |
| Delivery flag | derived: **Could not deliver** when no recipient could be built or every recipient failed (US-30-20) |
| History | append only: created, edited (old text), sent for approval, approved, returned, sent, withdrawn, with who and when |
Notes of Closed years stay readable on the student page, tagged with the academic year (US-30-18).

### 3.5 Note template (SRS `note_templates`; per school)
category, language (`en`, `gu`, `hi`), text with `{n}` (up to 300 characters), active. Maintained by the Coordinator of the school (Q31). Seed: three English templates per category and one Gujarati sample, all with demo wording. A template is never deleted, only made inactive.

### 3.6 "Do not send notes" on a guardian (new field on `GuardianRecord`, change to Flow 9)
`notesBlocked?: { reason 5 to 200 characters, by, at, letterRef? }`. Set and cleared by the Administrative Officer or the Principal on the Family tab of the student (screen b19); writes `logEvent`; the reason is visible only to the Administrative Officer and the Principal. The blocked guardian is never told, never sees the child's notes, counts, list or threads, and gets no message. Q8.

### 3.7 Diary visit (last time a family opened the Diary of a child)
`diaryVisits`: student, last opened at, last opened by (guardian id). Written when the parent's Diary list is read. Needed because the SRS "families that have not opened the Diary for 2 days" (US-30-15) cannot be derived from `homework_seen` alone (nothing is seen when nothing was posted). New entity, one row per student, about 550 rows at most.

### 3.8 Behaviour log (SRS `behaviour_log`): **derived, not stored**
Per student and year: points from **Sent** notes: Appreciation +1, Behaviour -1, every other category 0 (BR-30-06). A withdrawn, returned or awaiting note gives nothing. Per term (Flow 6 terms) for the report card remarks screen (Phase 39). Decision D4 (a table would have to be kept in step with withdrawals; the register pattern of Flow 13 derives instead).

### 3.9 Seen, submitted and review figures (never stored, derived)
Per homework: students who could see it, seen count and percent, submitted count, reviewed, to review (Submitted and not Reviewed), redo asked, late. Per division and day: items posted. Per note: Seen by (names) or Not seen, days since sent, Informed by phone.

## 4. Statuses and rules
Numbered so screens, tests and the API can quote them. **HW** homework, **NT** notes, **PV** privacy and delivery, **BL** behaviour log.

### Homework and classwork
- **HW1 Who may post.** A teacher with an allocation of that subject in that division covering today (`from` ≤ today ≤ `to`), or the **covering teacher** of a period of that division and subject on that date (a `SubstitutionRecord` Assigned for the date, BR-30-09). The pairs shown on the form are exactly these. A teacher who teaches the subject in 7-A and 7-B posts to both in one step (**one row per division**, one shared `batchId`, one shared set of attachments). Nobody else posts: the Class teacher who is not allocated the subject, Coordinator, Principal, Administrative Officer (Q20). The server answers 403 `NOT_ALLOCATED` for a pair the caller does not hold.
- **HW2 Where it appears.** In the Diary of every student who is, on the day it is viewed, in that division and, for an elective subject, takes that subject (Q19); and in the Student workspace when that exists (Q2). A student who joins the division later sees homework posted since joining and any item still due; a student who leaves sees nothing after the status date. Another division is never visible (404, never 403).
- **HW3 Post.** Saves with the server time; message "Posted to 38 students and their parents" (the count is the student count of HW2 at that moment); notifications go out at once (section 7). The Diary lists newest first. Post only in a Current year; not in a Closed or Upcoming year (`YEAR_CLOSED`, BR-30-12). A holiday or Sunday is allowed for the post itself (no rule forbids it; Q24 asks about the due date).
- **HW4 Type.** `homework` has a due date and may take online submission. `classwork` has no due date, no submission, a **taught on** day (today or up to 2 school days back, Q22) and the tag "Classwork"; it is **not** counted by the "No homework in 3 days" check or the daily limit.
- **HW5 Due date.** Today or later and inside the year; a Sunday, holiday or day the school is closed is **accepted with a notice** "14 Oct is a holiday: Diwali" (Q24). Editing the due date sends the "Homework due date changed" notification; editing only the text does not.
- **HW6 Online or notebook.** The tick "Students submit online" appears only when the class of the division is at or above the rule (Q17) and the type is `homework`. Not ticked or not offered: the card says **In notebook** to parents and the teacher's detail says "Done in the notebook; no online submission." The setting cannot be changed once a submission exists (`SUBMISSIONS_EXIST`).
- **HW7 Attachments.** Photos, PDFs, one voice note up to 2 minutes, links; limits from the rules (3.1). A wrong type or too-large file is refused with the limit named (`FILE_INVALID`: "Photos and PDFs up to 10 MB are allowed"; `ATTACHMENT_LIMIT`). The demo keeps the file name and size only (Q23).
- **HW8 Daily limit.** When the division already has the rule's number of Homework items **posted today** (withdrawn items not counted), the form shows a warning "5-A already has 3 homework items today." and **still posts** (warn, never block; SRS FL-30-01 E4, Q16).
- **HW9 Edit.** The author (or the same person's role as covering teacher for the same date) edits text, attachments and due date while the item is Posted and the year is Current. Parents see **Edited** with the time. The previous content goes into `history`. An edit never removes a submission. Q21 asks who else may edit or withdraw.
- **HW10 Withdraw.** The author withdraws a homework posted to the wrong division, with a reason (5 to 300 characters). It disappears from every Diary, stays on the school record as **Withdrawn**, and its submissions stay for the teacher but cannot be reviewed. Parents get no message unless the homework was seen by any family (then "Homework for 7-B was withdrawn." goes to the families that had opened it; Q21).
- **HW11 Seen.** When a parent opens the Diary list for a child, each homework in that list is marked seen for that child once, by the guardian who opened it (`POST .../seen`; a GET never changes data). **Seen by parents** = children seen / children who could see it, shown as a whole percent, **never 100 until all have seen it**. The teacher's detail lists each child as Seen or Not seen with the guardian name (no phone numbers). Q25.
- **HW12 Submission.** Allowed only when the homework has online submission, is Posted and the year is Current. The submitter is a **guardian of the child** from the Parent workspace (or the student from the Student workspace, Q2); the row records which. Up to 5 photos or 1 PDF, 10 MB each. Until the upload is complete nothing is marked Submitted (the mock uploads instantly; the contract keeps `clientRequestId`). A submission after the due date is accepted and marked **Late** (FL-30-02 A3). A second upload while Submitted replaces the files and keeps the old in `history`; after Reviewed it is refused (`ALREADY_REVIEWED`) unless the teacher asked to redo.
- **HW13 Review.** The teacher opens a submission and **Review** with an optional remark up to 200 characters (status Reviewed, the child and parent see the remark: "Reviewed: Good work"), or **Ask to redo** with a remark (status Redo asked; the card shows the remark and the upload button again). **Mark all as reviewed** marks every row that is **Submitted** (not Redo asked) with the remark "Checked" and answers "All submissions marked reviewed". Reviewing is done by the author, a teacher allocated to the same division and subject, and a covering teacher of that date. Class teacher and leaders read only.
- **HW14 Classwork and "Missed in class".** The parent's Diary shows the classwork under its day with subject and teacher. A child gets the line **Missed in class** when, on the **taught on** day, the child is **Absent or on Leave** in the daily register, or, for a period-wise division and a classwork that names its period, **Absent or on Leave in that period's register**. Late and Half day do not show it (Q22). The line is worked out when read from Flow 13 data, never stored, so an attendance correction changes it. It never shows the absence reason (Flow 13 R38).
- **HW15 Coordinator overview.** Last five working days by division and day (items posted, Homework type only), tiles **Posted in 5 days, Seen by parents (average), No homework in 3 days (division names, only classes expected to get homework, Q18), Online submissions (submitted / expected)**, and a latest-homework table with posted date, class, subject, title, teacher, due date, seen percent and "24/38 submitted" or "notebook". Scope: a Coordinator or Section Head sees classes in scope; Principal, Vice Principal, Administrative Officer and Trustees see all (read only).
- **HW16 Year closed.** After the year is Closed every homework and submission is read-only (BR-30-12). No post, edit, withdraw, review, submit.
- **HW17 Parents see only own children.** A child of another family answers 404. Homework is not a private matter: every family of the division sees the same homework, and a family never sees who else has or has not submitted.

### Notes: writing and the check
- **NT1 Who may write.** Rule "All subject teachers" (default): a teacher allocated any subject in the student's division, or its class teacher or co-class teacher. Rule "Class teachers only": only the class teacher or co-class teacher of the division. The button "Write a note" is **hidden** from a teacher who may not (the Teacher menu item stays; US-30-08). A teacher cannot write a note about a child who is the teacher's own (`isGuardianOf`: same mobile) and gets 403 `OWN_CHILD`; another teacher or the class teacher must (Q34).
- **NT2 Selecting students.** The teacher picks one division from own divisions, ticks one or more students from the roll list (1 up to the rule, default 10, "Select at least one student"), chooses the category and writes the note. The screen says "Only the selected child's parents will see it." One note row is made **per student**; each family sees only its own note.
- **NT3 Templates and `{n}`.** Chips for the chosen category fill the box; the teacher can edit. `{n}` becomes the child's **first name** per note; the hint says so. The note and templates may be in English, Gujarati or Hindi; the note is saved and shown in the same script (Q31). A voice note of up to 2 minutes may be attached (simulated, Q23). Text of 8 to 1,000 characters is required unless a voice note is attached.
- **NT4 Approval.** When the category is in the rule's list, the button reads **Send for approval**, a banner says "Behaviour notes go to the coordinator for a check before the parent sees them.", the note is saved **Awaiting approval** and an approvals request is raised: action `student_note` ("Note to parents"), title "Behaviour note to parents · Aarav Sharma", the full text in the detail, maker the writer, one request **per note** (Q30). Otherwise the note is **Sent** at once. Approval is **never** needed for Appreciation and General.
- **NT5 Who approves.** The approver is **not** the writer (engine rule: the maker never approves; **a writer who is also a Principal sends to a Trustee**). Order: the Coordinator or Section Head whose scope covers the division (all of them can decide), else the Vice Principal, else the Principal; a note written by that leader goes to the next person in the order or another leader of the same scope. The engine needs a person-level approver for this (Q4). The approver sees the full text, the teacher, the student and the category. **Approve** makes the note Sent and tells the writer ("Approved. Note sent to the parent."). **Return** needs a reason (5 to 300 characters), makes the note **Returned**, the parent never sees it and the writer is told the reason. Returning is the engine's "Rejected" with the note mapped to Returned; the engine's "Info requested" is not used for notes.
- **NT6 Edit and send again.** A note that is Awaiting approval or Returned can be edited by its writer ("edit freely before sending again"). Editing an Awaiting note first **withdraws the open request**, and saving raises a new request with a new number (Q29). A Returned note, edited, goes again through NT4. Edits keep the old text in the history. A **Sent** note cannot be edited, BR-30-05.
- **NT7 Withdraw.** A Sent note is withdrawn by its writer, or by the Principal or a Coordinator in scope, with a reason (5 to 300 characters). The note keeps its record; the parent sees "This note was withdrawn by the school" in place of the text and gets the message "A note sent on 12 Oct was withdrawn by the school."; the behaviour points go; a student page entry shows "Withdrawn"; replies already made stay in the thread read-only. A note that was Awaiting approval and is withdrawn by its writer before a decision ends **Withdrawn**, its request is Withdrawn, and the parent never sees it.
- **NT8 Year, student and role limits.** Notes are written only in a Current year for a student with an Active or Detained enrolment on the day. A Left student cannot get a new note; old notes stay on the record. After a year is Closed notes are read-only (BR-30-12, Q33).

### Notes: delivery, reading, replies
- **PV1 Recipients.** Built when the note is **Sent**: the guardians of the student's family, **less** every guardian with "Do not send notes" (BR-30-07). Both guardians receive it unless one is limited. For messages outside the app (WhatsApp, SMS) only guardians with "Receives messages" ticked get one (Q41). The note is visible to a guardian in the Parent workspace only when that guardian is on the recipient list.
- **PV2 What is shown to the parent.** Awaiting approval and Returned notes **do not exist** for a parent: not in the list, the count, Home or search (US-30-12). Sent notes show category, date, text in its script, voice note, teacher name, and the first acknowledgement ("Seen by Nirav Sharma, 14 Oct"); a Withdrawn note shows the withdrawn line only.
- **PV3 Channels.** App notification first; WhatsApp when the notification is not opened within the fallback time; SMS only when WhatsApp fails. **WhatsApp and SMS never carry the note text** (BR-30-04): "New note from the class teacher. Please open the school app." The app text is "Note from Kavita Desai about Aarav". Until a notification service exists (14a) the **App** step is skipped and the mock writes the WhatsApp or SMS line to the outbox, as in Flow 13c (WhatsApp, with SMS when the guardian's number ends in 0 in the demo). Recipient rows record the channel and the result (Q26).
- **PV4 Not delivered.** When the note has no recipient (all guardians limited) or every recipient failed, the teacher and the class teacher see **Could not deliver** on the note and the office is told (US-30-20).
- **PV5 Acknowledge.** A guardian taps Acknowledge: the note shows a tick and the guardian's name, "The teacher can see that you have read it", the teacher's list shows **Seen**, the detail shows "Seen by" with the name and date. **One guardian's acknowledgement is the school's "Seen"**; the other guardian still sees the note with the first guardian's name and may acknowledge too. It **cannot be undone** (`ALREADY_ACKNOWLEDGED` on a second tap by the same guardian). Posting a reply without tapping Acknowledge also records an acknowledgement with source "reply" (US-30-14).
- **PV6 Reply thread.** A Sent note has the box "Reply to the teacher". The reply (1 to 1,000 characters, no attachments) is added under the note with the guardian's name; the writer is notified. The writer answers in "Reply to the parent"; the guardians are notified. The thread is **between one family and the writer**; the class teacher and the approver can read it (BR-30-11); **no phone number appears on either side**; there is no group chat. Both recipient guardians see the whole thread (Q28). No reply box for a note that is Awaiting approval, Returned or Withdrawn, or in a Closed year. Messages follow the branch quiet hours (`heldForQuietHours`, 14a, Q26).
- **PV7 Not seen.** A Sent note with no acknowledgement after the rule's school days (default 2, Q11) is in the class teacher's **Not seen in 2 days** list with the student and guardian names (phone masked, Q12) and the guardians get one reminder by WhatsApp then SMS (no text, same wording as PV3, plus "Reminder:"). The class teacher records **Informed by phone** with a remark of 5 or more characters (and which guardian, optional): the note leaves the list and shows "Informed by phone" with the name and date. Whether this also counts as Seen: Q13.
- **PV8 Never in a list.** Notes never appear to other parents, to students, in class lists, division reports, exports or search (BR-30-01, US-30-20). Counselling notes (Phase 56) are a different thing and are **never shown here** (BR-30-08).
- **PV9 Staff reading.** Subject teacher: own notes only. Class teacher and co-class teacher: all notes about students of the division by any teacher. Coordinator or Section Head: notes of classes in scope. Principal and Vice Principal: all. Administrative Officer: all, read only, on the student page. Others: none (403). BR-30-02, FR-30-12.
- **PV10 Audit.** Create, send for approval, approve, return, send, edit, withdraw, acknowledge, reply, phone record, template change, rules change, "Do not send" set or cleared, delivery failure, overview and export each write `logEvent` and, for a note, a history line with the old text.

### Behaviour log
- **BL1 Points.** Sent Appreciation +1, Sent Behaviour -1, Academic, Health and General 0; only Sent counts; a withdrawn note takes its point away (BR-30-06). Q10 asks whether serious matters weigh more.
- **BL2 Staff only.** Points and rankings are shown to the class teacher, Coordinator, Section Head, Vice Principal and Principal. **Never** in the Parent or Student workspace (US-30-17).
- **BL3 Lists.** "Most appreciated" and "Behaviour concerns" each list up to **10** students with class and count for the chosen term, class or division. The class teacher sees own division; leaders see their scope. Q10 asks whether the school wants rankings at all (DPDP, section 8).
- **BL4 Report card hook.** `behaviourOf(studentId, termId?)` returns points and the list of the term's Sent notes (category, date, teacher, text for those allowed) for the remark screen of Phase 39; Flow 15 reads it.
- **BL5 Year.** Per academic year; a closed year's log is read-only.

## 5. Downstream
| Consumer | Uses | Flow / phase |
|---|---|---|
| Notification service, quiet hours, fallback time, message templates (DLT) | 14b writes the events of section 7 through the shared helper; 14a owns channels, quiet hours and the Messages page | 29 = 14a |
| Chat (parent starts a conversation) | Not in 14b (Q14); a Diary note thread is not a chat | 29 = 14a |
| Syllabus and lesson plans | Optional `syllabusTopicId` on homework; classwork days can show "taught" evidence for a lesson plan; the pair helper `postablePairs` (teacher + division + subject) is the same one 14c needs | 31 = 14c |
| Parent app and Home | "Diary" menu item (Homework, Notes), per child "2 homework due", "1 new note" in red, child chips | 33 |
| Teacher app and Home | Homework and Notes to parents menu, "6 to review", "Notes awaiting my reply" | 32 |
| Student app | Own homework, "Homework to do", upload photo. **Not built (Q2)**; the contract allows `uploadedBy: student` | 34 |
| Student page (Flow 9) | New **Notes** tab with the notes of the year, counts, "Seen" and withdrawn tags (Q3) and the "Do not send notes" switch on the Family tab | 12, 9 |
| Student timeline | There is none yet; a combined timeline is a later item (Q3). The Notes tab is the note history until then | 12 |
| Report card remarks | `behaviourOf` and the term's note list | 39 |
| Promotion, transfer certificate | **None.** Notes and points are never printed on a TC or used to decide promotion | 41, 42 |
| Health and infirmary | A Health note may be shown to the Nurse and linked to the infirmary record (Q15) | 55 |
| Counselling | Never shown here; a teacher who needs counselling uses Phase 56 (Q36) | 56 |
| AI insights | Must **not** use notes or points to rank or label a child before the DPDP check (section 8) | 68 |
| Attendance (Flow 13) | Read only, for "Missed in class"; nothing is written back | 13 |
| Substitution (Flow 13e) | Read only, for the covering teacher's right to post | 13e |
| Approvals (Flow 11a) | New action `student_note`, person-level approvers, an Approvals inbox category and panel that shows the full text; **amount-free**, like `attendance_correction` | 11 |
| Exams and marks | Nothing is shared | 15 |
| Fees | **None.** Homework, notes and points never touch fees | 11, 12 |
| Home and menus | Teacher, Coordinator, Principal and Parent cards (screen b21); menu items in section 11 | 3, 8 |
| Flow 9 import roll back | Add "has homework or notes" to `rollBackReason` in `src/mock/importService.ts`; a division with homework cannot be deleted | 9 |

## 6. Documents and reports
Print pages (`@media print`) and CSV downloads, written by `logEvent` on export.
- **Homework register** (CSV and A4): date, class and division, subject, type, title, teacher, due date, seen percent, submitted, reviewed. Coordinator and Principal.
- **Submission list of one homework** (CSV): roll, student, status, late, reviewed on, remark. Teacher and Coordinator.
- **Notes register** (CSV, **no note text in the file**): date, student, class, teacher, category, status, seen or not, days since sent. Principal and Coordinator; export of notes with text is not built (privacy: Q9).
- **Behaviour summary of one student** (A4, for a parent meeting): points by term and the note dates and categories, **without** other children's data; staff only.
Parents get no export of notes in this release (a parent may see all notes about own child on screen; DPDP right of access is met through the app, Q9).

## 7. Notifications (outbox only in the mock; WhatsApp and SMS need registered templates before real sending)
| Event | To | Channel | Text (variables in braces) |
|---|---|---|---|
| Homework or classwork posted | Guardians (and students when Q2 is built) of the division | App | New {subject} homework for {division}: {title}. Due {date}. / {subject} classwork for {division} is in the Diary. |
| Homework due date changed | same | App | {subject} homework for {division} is now due on {date}. |
| Homework withdrawn | Families that had seen it | App | {subject} homework for {division} was withdrawn. |
| Submission reviewed or redo asked | Guardian who submitted (and the student) | App | {teacher} reviewed {student}'s {subject} homework: {remark}. / asked {student} to redo {subject} homework. |
| Note sent | Guardians of that child only | App, then WhatsApp, then SMS (no note text outside the app) | App: Note from {teacher} about {student}. WhatsApp and SMS: New note from the class teacher. Please open the school app. |
| Note sent for approval | The approver(s) | App, Approvals inbox | Behaviour note to parents is waiting for your check. (no student name, no text in the message) |
| Note approved | Writer | App | Your note is sent to the parent. |
| Note returned | Writer | App | Your note is returned: {reason}. |
| Parent acknowledged or replied | Writer | App | {guardian} replied to your note about {student}. / {guardian} has read your note about {student}. |
| Teacher replied | Guardians of that child | App | {teacher} replied to your message about {student}. |
| Note not seen in N days | Guardians (WhatsApp then SMS); class teacher (list, App) | WhatsApp, SMS; App | Reminder: there is a note from the class teacher. Please open the school app. |
| Note could not be delivered | Class teacher, writer, office | App | The note about {student} could not be delivered. Please contact the family. |
| Note withdrawn | Guardians of that child | App | A note sent on {date} was withdrawn by the school. |
Rules: a parent message **never** carries note text, category, the teacher's remark about behaviour or health, or another child's name. Staff messages never carry note text either (the text is read inside the app). Every WhatsApp and SMS text becomes a registered template with fixed variable slots when real sending starts. The "posted by 4:00 pm, notified within 5 minutes" promise (US-30-04) is a real-backend service level; the mock sends at once. Messages that fall in quiet hours are held (14a). The mock outbox keeps 30 messages, so each event writes a **sample** to the outbox; the note record holds the delivery results.

## 8. Legal and compliance (India)
No new research was done for this brief; the legal lines are carried from the Flow 13 brief (its section 8) and from the SRS. **Unverified** means not confirmed from an official text.
- **DPDP Act 2023 and Rules 2025 (children).** A child is a person under 18. Notes about one child are **personal data of a child**; a Health note can reveal health. Section 9 asks for verifiable parental consent and bars tracking, behavioural monitoring and targeted advertising aimed at children; the Fourth Schedule, Part A relieves **educational institutions** from those two duties where processing is limited to tracking and behavioural monitoring for the **institution's educational activities or in the interests of the safety of enrolled children** (second-hand: **confirm against the Gazette**). Built from this: notes are written and read only by staff with a reason (BR-30-02), only the child's guardians receive them, the parent can see everything kept about the child's notes (right of access, met on screen), and **no profiling**: points are staff-only, never shown to parents or students, never fed to Phase 68 without a legal check. **The "Most appreciated" and "Behaviour concerns" top-10 rankings and negative points are the part most exposed to the "behavioural monitoring" reading**; they are built because the SRS asks, but behind the Principal's switch and flagged in Q10 for legal advice.
- **What the consent notice must say, retention, correction and erasure** (SRS open 5): not known. The privacy notice and parent consent are still "Draft: legal review pending" (D6, PROJECT_STATE item 6). Default built: nothing is deleted in the mock; a parent who asks for a note to be corrected or erased goes to the school office, the Principal withdraws it with a reason, the record is kept for audit (Q9). A **Health** note is treated as sensitive: staff may read it only per PV9, no export with text.
- **Separated parents and custody.** The "Do not send notes" flag is the school's tool; it must be set from a written instruction (court order or the parent's letter; `letterRef` optional) and the reason is visible to the Administrative Officer and Principal only. The flag blocks **notes**; whether it must also block the Diary homework, attendance alerts, fee messages and circulars is a question for management and a lawyer (Q8). A blocked guardian must never be able to tell that a flag exists.
- **Children's safety disclosures.** A note is not a channel for abuse or safeguarding reports. Counselling and child-protection matters belong to Phase 56 and are never shown here (BR-30-08); the school's child-protection duties under the POCSO Act and the school's own policy are **not verified here** and need a legal and policy check before a note category "Behaviour" is used for such matters (Q36).
- **SMS and WhatsApp.** TRAI DLT (TCCCPR 2018) needs a registered header and a registered template per message; the neutral SMS text of PV3 is the one template. WhatsApp utility template and the guardian's opt-in ("Receives messages", Flow 3 and 9 consent). Classification of a school note alert (service or transactional) and whether a template without the child's name is accepted: **unverified** (as in Flow 13, Q27 here).
- **Language.** FR-30-07 asks for Gujarati and Hindi text. The app UI is English only (D2, PROJECT_STATE); the **content** of a note may be in any script. A parent who cannot read English still gets the teacher's own script; button labels are English until D2 changes.
- **Retention (RTE, school records).** The period for diaries, behaviour records and notes under CBSE or Gujarat rules was **not found: unverified**; same legal item as Flow 5 and Flow 13 (Q9).
- **Corporal punishment and discipline.** RTE Act section 17 prohibits physical punishment and mental harassment of a child (stated from the Act, not re-read here): a note must not record a punishment as a disciplinary act; the template wording for Behaviour notes is neutral and reviewed (seed).

## 9. Edge cases
Homework: teacher posts to a pair that changes mid-day (allocation ended: refused); a teacher allocated "Theory" and "Practical" parts of one subject (one pair "Physics", the part is not asked); a subject taught to a division but the teacher on leave (the covering teacher posts for that date only); the same title posted twice by double-tap (`clientRequestId` returns the first); posting while the network drops (contract only: `clientSubmittedAt`, E3 draft is a phone-app item); a division with no students ("Posted to 0 students": refused `NO_STUDENTS`); a division of 38 where 3 take an elective that is not the subject (not counted); a child who joined yesterday; a child moved from 7-A to 7-B after homework was posted; a child Left; a twin pair in one division with one family and one parent (Seen counted per child, the parent's list shows one card per child chip); two children in different divisions (chips switch); a parent with no linked child (empty state "No child is linked to this mobile number. Ask the school office."); homework with online submission edited to notebook after a submission arrived (refused); resubmission after Reviewed (refused); a submission while the homework is withdrawn (refused); a late submission; a 6 MB photo (allowed, 11 MB refused); a link without `https`; a voice note of 3 minutes; the due date earlier than the posted date; due date on Sunday; due date on a holiday; classwork for yesterday that was a holiday (refused); a student Absent in the daily register but Present in a later period (period-wise: "Missed in class" follows the period); classwork before the attendance register is marked (no line yet); attendance corrected afterwards (the line follows); two teachers post for the same division the same period; the daily limit reached; a Coordinator opens a division outside the scope (404 on the division, not 403); homework of a Closed year opened from the Diary history (read only); a school whose billing state is Read-only keeps Diary reading and posting working (as in Flow 13 R17); a Payment-hold, suspended or archived school is frozen.
Notes: note to a child on the roll of two divisions by a move; the writer is also the child's class teacher; a teacher who is also a guardian of the child (NT1, Q34); note text only spaces ("Write the note"); note of 1,001 characters; a Gujarati note with `{n}` (the first name is the English name from the record; the note keeps the script of the typed text); a voice-only note; three students ticked and one is Left during writing (refused with the name); a family where both guardians have the same mobile (one recipient); a family with one guardian blocked; every guardian blocked (note saved Sent, **Could not deliver**, shown to the teacher and class teacher, never to anyone else); a guardian who has no mobile (Failed); a parent opens the Diary on a shared mobile in the Student workspace (the Student workspace never shows notes: the same login number as the student, "Who is using the app?", Flow 1); the approver is on leave (the request can be passed to the next in the order by the Principal: not built, listed in section 14); the only Coordinator wrote the note (goes to the Vice Principal or Principal); the Principal wrote the note (goes to a Trustee, engine rule); the approver approves after the year closed (refused `YEAR_CLOSED`); the writer edits a note while the approver is deciding (the approval then fails `REQUEST_CHANGED`, the note shows the new text); a Returned note never edited (stays Returned, no reminder); the writer is Left (the class teacher answers the thread, Q28); the parent replies to a withdrawn note (refused); a reply with only spaces (refused, "Write a reply"); 500 replies in a thread (a limit per guardian per note per day of 20 is proposed, Q28); two guardians acknowledge at the same time (both rows kept, the first is "Seen by"); a guardian is blocked after acknowledging (the old acknowledgement stays, the guardian sees nothing new and the note disappears for that guardian); a note about a child who moves division (the new class teacher sees it, Q40); a student promoted (old notes stay with the year tag); a division with no class teacher (no "Not seen" list owner: the Coordinator in scope gets it); not-seen count across a long holiday (school days only, Q11); notes counted for 3,000 students (the overview is filtered by scope); two notes for the same child on one day (both points count); a Behaviour note withdrawn after report card remarks were written (the points drop; the remark is the teacher's text); the same teacher writing 40 notes a day (no limit in the SRS: an alert to the Principal is not built).

## 10. Decisions
**Carried over (do not re-ask):** the maker never approves and a Principal as maker goes to a Trustee (PROJECT_STATE 2026-10-10); English only for the app UI (D2), content may be in any script; notifications go to the outbox only and the outbox keeps 30 messages (Flow 13 D12 pattern); no clock in the mock: time rules are worked out when read; a parent sees the children of the family found by guardian mobile (partner #48); Flow 10b (ID cards and certificates) is out of scope; roles hide or disable with a reason; responsive at 375, 768, 1440 and 1920 and Light and Dark; demo names only from `docs/reference/demo-cast.md`; **parent consent in the demo app is accepted without asking** (user, 2026-10-20).

**Answered by the user for this flow:** nothing yet.

**Working rules proposed while writing this brief (flagged so they are not silent):**
- D1 **One flow, three build parts** (section 14), screens b1 to b22 numbered across them.
- D2 **File and voice content is simulated**: the mock keeps names, sizes and durations only; a demo placeholder is shown instead of the picture. Mirrors the Flow 9 and Flow 13 papers. Q23.
- D3 **Homework seen is per child**, marked by `POST .../seen`, never by a GET (Q25).
- D4 **The behaviour log is derived** from Sent notes at read time; no table (section 3.8).
- D5 **"Edited" is a flag**, not a status (`editedAt`); statuses are Posted and Withdrawn.
- D6 **Notes, replies, acknowledgements and recipients are embedded in the note record** and homework seen in the homework record, to stay inside the 5 MB saved-database limit (the saved mock database was already 2.8 MB at Flow 11a). Seed size is checked at build.
- D7 **`DB_VERSION` is bumped at build**; the number depends on 14a and 14c.
- D8 **Demo seed (for the build session):** Demo School Bopal, Current year: homework and classwork for the last 5 working days **only for divisions that have a teacher allocation in the seed** (the seeded allocation is deliberately partial, PROJECT_STATE section 7) with seen maps and, for online-submission classes, about 20 submissions in the states Submitted, Reviewed, Redo asked, Late; Aarav Sharma (5-A, roll 12): one classwork he "missed" (a day he was Absent in the Flow 13 seed; 5-A is below Class 6, so its homework is notebook only), his parent Nirav Sharma has **1 Appreciation note acknowledged** (+1), **1 Academic note not seen**, and a Behaviour note **Awaiting approval** that Nirav cannot see; a Returned note; a Withdrawn note; a Gujarati note; a note with a reply thread; two notes not seen for more than 2 school days in one class (the "Not seen" list); a second demo family where one guardian is "Do not send notes" (not Aarav's, so the main demo parent keeps seeing his notes); the templates; the rules row. Approvers in the seed: the Section Head of Primary (Sunil Trivedi) for 5-A, Anjali Mehta (Coordinator, Middle and Secondary) for 7 and above, Sunita Mehta (Vice Principal), Kiran Desai (Principal). Teacher logins: Isha Menon (class teacher of 5-A).

## 11. Screens (proposed; docs are written after the questions are answered)
Screen numbers restart at 1 and are named b1, b2, ... for this brief (14a and 14c have their own letters). Pages are lazy loaded, tokens only, every state built (loading, empty, error with retry, validation, submitting, success, locked or denied). Staff routes live under `/schools/:schoolId/diary/...` with menu redirects `/school/homework`, `/school/notes`, `/school/diary` that go to the right page by role; parent routes under `/parent/diary`.

**14b-I Homework and the parent Diary (staff web, phone first for the teacher)**
- **b1 Homework list** (teacher, class teacher). `/schools/:schoolId/diary/homework`. Tabs **Mine** and (class teacher) **My class**. Cards with subject, title, division, due date or the tag Classwork, "seen 82% · 24/38 submitted · 6 to review" (online) or "In notebook", Edited and Withdrawn chips. Filters: division, subject, type, status, week. "Post homework" button. States: none posted, year closed, not allocated to anything ("You are not allocated to a division yet.").
- **b2 Post homework or classwork** (teacher, covering teacher). `/diary/homework/new` and `/diary/homework/:hid/edit`. Type switch; pair picker (my division and subject pairs, several divisions of one subject can be ticked); title, instructions, due date or taught on and period; attachments (photo, PDF, voice, link; simulated); "Students submit online" tick shown by class; daily-limit and holiday notices; result "Posted to 38 students and their parents". Edit mode keeps the same form with "Save changes" and a "Due date changed" notice.
- **b3 Homework detail and submissions** (teacher, class teacher, Coordinator read). `/diary/homework/:hid`. Header (title, division, subject, due, attachments, edited), figures (seen, submitted, to review, late, redo), roll list with Seen and the submission status, **Mark all as reviewed**, **Withdraw** (reason), **Edit**. Notebook homework shows "Done in the notebook; no online submission."
- **b4 Review a submission** (drawer on b3). Photos or PDF (placeholder), remark up to 200, **Review**, **Ask to redo**, previous uploads, next and previous child.
- **b5 Homework overview** (Coordinator, Section Head, Vice Principal, Principal; Administrative Officer and Trustees read). `/diary?tab=homework`. Tiles (Posted in 5 days, Seen by parents, No homework in 3 days with division names, Online submissions), **Homework by division** table for 5 working days, **Latest homework** table with filters and CSV, the rules shortcut for those who may.
- **b6 Parent Diary: Homework** (parent). `/parent/diary`. Child chips; cards newest first grouped by day; "Due 14 Oct" amber or "Was due 14 Oct"; attachments; classwork with the tag and **Missed in class**; "In notebook" or **Submit photo**; states Submitted, Late, Reviewed with the remark, Redo asked with the remark and the upload button; empty "No homework yet."; no child; error with retry. Marks the listed items seen.
- **b7 Submit work** (drawer on b6, parent). Pick up to 5 photos or 1 PDF (simulated), preview names, **Submit**, "Photo uploaded. The teacher will review it."; limits and wrong type messages.

**14b-II Notes to parents**
- **b8 Notes to parents** (teacher). `/diary/notes`. Tabs Sent, Waiting for check, Returned, Needs reply. Row: student and class, category, date, first words, status and **Seen**, **Not seen**, **Informed by phone** or **Could not deliver**; "Write a note" (hidden when the rule forbids).
- **b9 Write a note** (teacher). `/diary/notes/new`. Division, roll list with ticks (limit), category, template chips, text with the `{n}` hint, language shown by script, voice note (simulated), banner "Only the selected child's parents will see it.", the approval banner and **Send for approval** or **Send to parents**; results "Sent to the parents of 3 students" or "Sent to the coordinator for a check".
- **b10 Note and thread** (writer, class teacher, approver read). `/diary/notes/:noteId`. Text, status, history with old text, "Seen by", recipient delivery, thread, **Reply to the parent**, **Edit** (Awaiting or Returned), **Withdraw** (reason), **Send again**.
- **b11 Notes for my class** (class teacher, co-class). `/diary/notes/class`. All notes of the division by any teacher with student, teacher, category, text, last reply, Seen; the **Not seen in 2 days** list with guardian names and **Informed by phone**; the families that have not opened the Diary for 2 days.
- **b12 Informed by phone** (drawer on b11): guardian (optional), remark 5 or more characters, date.
- **b13 Notes overview** (Coordinator, Section Head, Vice Principal, Principal; Administrative Officer read). `/diary?tab=notes`. Tiles (Notes this month with appreciation and behaviour counts, Acknowledged percent, Not seen in 2 days, Waiting for approval), category buttons with counts, table (date, student with class, teacher, type, text with last reply, status). A row opens the student's **Notes** tab. Scope applies.
- **b14 Check before sending** (named approvers, Principal). `/diary?tab=check`. Waiting notes with full text, teacher, student, category; **Approve** ("Approved. Note sent to the parent."), **Return** (reason 5 to 300), **Approve selected**; the same decision from the Approvals inbox panel (a new category "Notes" and a panel with the text). A writer sees "You wrote this note. Someone else must approve it." disabled.
- **b15 Diary rules and templates** (Principal and Administrative Officer edit; others read). `/diary/rules`. Rules card (3.1), plain-language preview ("Behaviour notes are checked by the Coordinator before the parent sees them."), templates table by category and language with Add, Edit, Activate or Deactivate (Coordinator, Principal).
- **b16 Parent Diary: Notes** (parent). `/parent/diary/notes`. Child chips, notes newest first with category tag, date, text, voice placeholder, teacher; the tab shows "Notes (1)" for not acknowledged; highlighted border and **Acknowledge** on new notes; withdrawn line; empty "No notes yet."
- **b17 Note with Acknowledge and reply** (parent). `/parent/diary/notes/:noteId`. Note, **Acknowledge**, "Seen by", thread, "Reply to the teacher" box (1 to 1,000, "Write a reply"), quiet-hours line, no reply box for withdrawn or closed.
- **b18 Student page: Notes tab** (class teacher, Coordinator and Section Head in scope, Vice Principal, Principal, Administrative Officer). Change to `/schools/:schoolId/students/:studentId` (tab "Notes", Q3): count this year, notes with category, teacher, date, text, replies, Seen; other users see the card "Notes are visible to the class teacher, coordinators and the office."; behaviour points for the year for staff who may.
- **b19 Family tab: "Do not send notes"** (Administrative Officer, Principal). Change to the Flow 9 Family tab: a switch per guardian with reason and letter reference, a confirmation ("This parent will not receive or see any note about this child."), audit; shown as a chip on the guardian row for the roles that may see it.

**14b-III Behaviour log and Home**
- **b20 Behaviour log** (class teacher own division; Coordinator, Section Head, Vice Principal, Principal). `/diary?tab=behaviour`. Most appreciated and Behaviour concerns (up to 10 each, class and count), filter by class, division, term; a row opens the student's Notes tab; "Points are for staff only." Off when the Principal turns the log off (Q10).
- **b21 Home cards.** Teacher: "Homework to review" (count), "Notes needing a reply"; class teacher: "Notes not seen in 2 days"; Coordinator and Section Head: "Notes to check", "Divisions with no homework"; Principal: "Notes waiting for approval", "Notes not seen in 2 days"; Parent: per child "2 homework due" and "1 new note" (red).
- **b22 Student: Homework** (student workspace). `/student/homework` **not built in this release** (Q2); listed so the numbering is stable.

Menu changes at build: Teacher gets **Homework** and **Notes to parents** (the Diary groups); Principal, Vice Principal, Section Head, Coordinator and Administrative Officer: the Daily item "Homework and notes" (currently planned, flow 14) opens `/school/diary` and redirects by role; Trustee: the same item opens the homework overview only; Parent: the Family group item "Diary" opens `/parent/diary` (the Messages item belongs to 14a); Student: unchanged until Q2. Approvals inbox gets the category Notes. Student page gets the Notes tab. No new Setup checklist step (Flow 8 keeps its ten).

## 12. API contract (proposed, school scoped, under `/schools/:id/diary`; parent paths under `/parent/diary`)
Errors use `{ code, message, fields? }`. Common: 403 `NOT_ALLOWED`, `NOT_ALLOCATED`, `READ_ONLY` (trustee), the school lock codes of Flow 9, `YEAR_CLOSED`; 404 for a division, child, note or homework the caller may not see. Every read carries `can` flags and a `readOnlyReason`.

| Method and path | Purpose | Notable errors |
|---|---|---|
| GET `/diary/rules`, PUT `/diary/rules` | Rules (3.1) | `VALIDATION_ERROR` (`fields`), `NOT_ALLOWED` |
| GET `/diary/homework/options?date=` | The caller's pairs `{ divisionId, divisionLabel, subjectId, subjectName, classNumber, onlineAllowed, studentCount, postedToday }`, limits, today's date | |
| POST `/diary/homework` | `{ type, targets: [{ divisionId, subjectId }], title, instructions?, dueDate?, taughtOn?, slot?, onlineSubmission, attachments: [{ kind, name, size, durationSec?, url? }], clientRequestId, clientSubmittedAt? }` → `{ items: [{ id, divisionLabel, students }], message, warnings }` | `NOT_ALLOCATED`, `VALIDATION_ERROR` (`title`, `dueDate`), `DUE_PAST`, `FILE_INVALID`, `ATTACHMENT_LIMIT`, `ONLINE_NOT_ALLOWED`, `NO_STUDENTS`, `YEAR_CLOSED` |
| GET `/diary/homework?scope=mine\|class\|school&divisionId=&subjectId=&type=&status=&from=&to=` | List with figures (`seenPercent`, `submitted`, `students`, `toReview`) | |
| GET `/diary/homework/:hid` | Detail with the roll list `{ studentId, roll, name, seen, seenBy?, submission? }`, history, `can { edit, withdraw, review }` | |
| PUT `/diary/homework/:hid` | Edit title, instructions, dueDate, attachments, onlineSubmission | `SUBMISSIONS_EXIST`, `DUE_PAST`, `NOT_EDITABLE` |
| POST `/diary/homework/:hid/withdraw` | `{ reason }` | `VALIDATION_ERROR` (`reason`) |
| GET `/diary/homework/:hid/submissions/:studentId` | Files, history, late flag | |
| POST `/diary/homework/:hid/review` | `{ studentId, decision: reviewed or redo, remark? }` | `ALREADY_REVIEWED`, `NO_SUBMISSION` |
| POST `/diary/homework/:hid/review-all` | `{ remark? }` ("Checked") → `{ reviewed }` | `NOTHING_TO_REVIEW` |
| GET `/diary/overview/homework?date=&classId=` | Tiles, division by day table, latest homework | `FUTURE_DATE` |
| GET `/diary/notes/options` | Divisions the caller may write for, roll lists, categories and whether each needs approval, templates, `maxStudents`, `canWrite` | |
| POST `/diary/notes` | `{ divisionId, studentIds: [], category, text?, language?, voice?, clientRequestId }` → `{ notes: [{ id, studentId, status }], sent, awaitingApproval, message }` | `NOT_ALLOWED`, `OWN_CHILD`, `TOO_MANY_STUDENTS`, `STUDENT_NOT_IN_DIVISION` (`studentIds.N`), `VALIDATION_ERROR` (`text`, `studentIds`), `YEAR_CLOSED` |
| GET `/diary/notes?scope=mine\|class\|school&category=&status=&studentId=&divisionId=&seen=` | List (text trimmed to 120 characters in the list) | |
| GET `/diary/notes/:nid` | Detail: text, status, history, recipients, acknowledgements, thread, `can { edit, send, withdraw, reply, decide, phone }` | |
| PUT `/diary/notes/:nid` | Edit text or category while Awaiting or Returned (an Awaiting note first withdraws its open request) | `NOTE_NOT_EDITABLE` |
| POST `/diary/notes/:nid/send` | Send a Returned or edited note again (raises a new request when it needs approval) | `NOTE_NOT_EDITABLE` |
| POST `/diary/notes/:nid/decision` | `{ decision: approve or return, reason? }` (same effect as the Approvals inbox decision of Flow 11a on the request of the note) | `SELF_APPROVAL`, `NOT_ALLOWED`, `REASON_REQUIRED`, `ALREADY_DECIDED`, `YEAR_CLOSED` |
| POST `/diary/notes/:nid/withdraw` | `{ reason }` | `VALIDATION_ERROR` (`reason`), `NOT_ALLOWED`, `ALREADY_WITHDRAWN` |
| POST `/diary/notes/:nid/replies` | Teacher reply `{ text }` | `NOTE_NOT_REPLYABLE`, `VALIDATION_ERROR` (`text`) |
| POST `/diary/notes/:nid/phone` | `{ guardianId?, remark }` ("Informed by phone") | `VALIDATION_ERROR` (`remark`), `NOT_ALLOWED` |
| GET `/diary/notes/check` | Notes the caller must decide (full text) | |
| GET `/diary/notes/not-seen?divisionId=` | Class teacher list; GET `/diary/notes/families-not-opened?divisionId=` families with no Diary visit for N school days | |
| GET `/diary/overview/notes?month=&classId=` | Tiles and table for Coordinator and Principal | |
| GET `/diary/behaviour?divisionId=&classId=&termId=` | Most appreciated and Behaviour concerns (up to 10) | `NOT_ALLOWED`, `LOG_OFF` |
| GET `/diary/students/:sid/notes?yearId=` | Notes tab; GET `/diary/students/:sid/behaviour?termId=` points and term note list (Phase 39 hook `behaviourOf`) | |
| GET `/diary/templates`, POST `/diary/templates`, PUT `/diary/templates/:tid` | Templates; `{ category, language, text, active }` | `VALIDATION_ERROR` (`text`), `NOT_ALLOWED` |
| PUT `/schools/:id/students/:sid/guardians/:gid/notes-block` | `{ blocked, reason?, letterRef? }` (Flow 9 area) | `NOT_ALLOWED`, `VALIDATION_ERROR` (`reason`) |
| GET `/diary/export/homework`, `/diary/export/notes` | CSV (section 6) | |
| GET `/parent/diary` | Children of the family: `{ studentId, name, divisionLabel, homeworkDue, newNotes }` | empty list when no child is linked |
| GET `/parent/diary/homework?studentId=&type=` | The child's homework and classwork, newest first, each with `missedInClass`, `dueState`, `submission { status, late, remark }` | 404 for another family's child |
| POST `/parent/diary/homework/seen` | `{ studentId, homeworkIds }` marks seen and writes the diary visit | |
| POST `/parent/diary/homework/:hid/submission` | `{ studentId, files: [{ name, size, kind }], clientRequestId }` | `SUBMISSION_NOT_ALLOWED`, `ALREADY_REVIEWED`, `FILE_INVALID`, `ATTACHMENT_LIMIT`, `HOMEWORK_WITHDRAWN` |
| GET `/parent/diary/notes?studentId=`, GET `/parent/diary/notes/:nid` | Only Sent and Withdrawn notes to a recipient guardian; unacknowledged count | 404 for any other note |
| POST `/parent/diary/notes/:nid/acknowledge` | One tap | `ALREADY_ACKNOWLEDGED` |
| POST `/parent/diary/notes/:nid/replies` | `{ text }` (also acknowledges) | `NOTE_NOT_REPLYABLE`, `VALIDATION_ERROR` (`text`), `RATE_LIMIT` |
| (14a) notification helper | `notify(event, recipients, text)` used by every event of section 7 | |
Client: `src/api/endpoints/diary.ts`, DTOs `src/api/dto/diary.ts`, forms `src/lib/validationDiary.ts`; tags `Diary`, `Homework`, `Notes`; a homework post or review refreshes `Homework`; a note decision refreshes `Notes` and `Approvals`; a parent's Diary read refreshes the Home cards.

## 13. Questions (each has a proposed default and a source; PARTNER = only real school management can answer and goes to `docs/reference/design-partner-questions.md` when the user agrees; USER = the user decides; LEGAL = needs legal advice). Status of every question: **open**.
| # | Kind | Question | Proposed default | Source | Status |
|---|---|---|---|---|---|
| Q1 | USER | Split Flow 14b into three build parts? | **14b-I Homework and Diary (b1 to b7), 14b-II Notes (b8 to b19), 14b-III Behaviour log and Home (b20, b21)** (section 14) | Flows 11, 12, 13 | Open |
| Q2 | USER | Build the Student workspace "Homework" page (US-30-05) in this flow? The Student workspace and its consent (Phase 34) are not built; a student shares a number with a parent today. | **No.** A parent submits for the child; the contract carries `uploadedBy student` for later. b22 stays a placeholder. | SRS US-30-05, Phase 34; `src/app/navigation.ts` | Open |
| Q3 | USER | The SRS asks for a "Daily" tab and a student timeline on "Student 360". The built student page has no Daily tab and **no timeline**. What to build? | A new **Notes** tab on the student page; the SRS "timeline entry" = the note list in date order. A full cross-module timeline is a separate item for later. | SRS US-30-18, FR-30-15; Flow 9 profile | Open |
| Q4 | USER | The engine accepts only Principal and Trustee as approver roles (`ApproverRole`); notes need a Coordinator, Section Head or Vice Principal. Allow a person-level approver list for `student_note` (the engine already has `approverIds` for leave)? | **Yes**: action `student_note`, amount-free (like `attendance_correction`), `approverIds` = leaders in scope, else Vice Principal, else Principal; the maker never approves. This is a small engine change to be flagged for the build. | SRS US-30-10, US-30-11; `src/domain/approvals.ts` | Open |
| Q5 | PARTNER | Who approves when there is no Coordinator for the section? Our leader roles are Coordinator **and** Section Head: Primary's leader in the seed is a Section Head. | Any Coordinator or Section Head whose scope covers the division, else Vice Principal, else Principal. | SRS open 6, US-30-11 | Open |
| Q6 | PARTNER | Can every subject teacher write notes, or only the class teacher? | **All subject teachers** (rule switch, default as the prototype). | SRS open 2, US-30-11 | Open |
| Q7 | PARTNER | Which note categories need a check before the parent sees them? | **Behaviour only**; Academic and Health can be ticked. Appreciation and General never. | SRS open 3, US-30-11 | Open |
| Q8 | PARTNER + LEGAL | Separated or divorced parents: who in the school records that a guardian must not receive notes, on what paper, and must the same flag also stop homework, attendance alerts, fee messages and circulars? | A flag **on the guardian**, set by the Administrative Officer or the Principal from a written instruction, silencing **notes only**; the flag is invisible to the blocked guardian. Other messages stay on until management says otherwise. May the Administrative Officer change the Diary rules (SRS says Principal or branch admin)? Default yes. | SRS open 4, US-30-11, BR-30-07 | Open |
| Q9 | LEGAL | DPDP: what must the consent notice say about notes, how long are notes kept, may a parent ask for a note to be corrected or erased, is a Health note special? | Nothing deleted in the mock; the parent asks the office, the Principal withdraws with a reason; CSV of notes has no text; wording tagged "Draft: legal review pending". | SRS open 5; Flow 13 section 8 | Open |
| Q10 | USER + LEGAL | Build behaviour **points, rankings and negative points**? They are behavioural monitoring of children (DPDP s.9; Fourth Schedule educational exemption to be confirmed). Should serious matters weigh more than 1 point? | Build as the SRS asks (+1 and -1, staff only, never to parents or students), behind a Principal switch **"Behaviour log"**, default **on**; no extra weights; Phase 68 must not use it before a legal check. | SRS US-30-17, open 8; BR-30-06 | Open |
| Q11 | PARTNER | After how many days is a note "not seen"? Calendar days or school days? | **2 school days** (setting), one reminder, then the class teacher calls. | SRS open 9, US-30-15 | Open |
| Q12 | PARTNER | May the class teacher call the parent from a personal phone, or only through the school line or click-to-call? Teachers see parent mobiles masked in this app (Flow 9 D1). | The list shows guardian names and a **masked** number; the teacher asks the office, or uses the school line; click-to-call is later. | SRS open 11; Flow 9 D1; Flow 13 follow-up | Open |
| Q13 | USER | Does "Informed by phone" make the note Seen? The SRS data says the first acknowledgement row marks Seen and lists the phone source as one source. | It **removes the note from the Not seen list** and shows "Informed by phone", but the parent's own acknowledgement is still counted separately: the Principal tile "Acknowledged" counts button and reply only. | SRS data `note_acknowledgements`, US-30-15, US-30-16 | Open |
| Q14 | USER | May a parent start a note to a teacher (for example to explain an absence)? | **No**; the parent replies to a teacher's note only. A parent chat belongs to Phase 29 (14a). | SRS open 12 | Open |
| Q15 | PARTNER | Should a Health note also go to the Nurse and be linked to the infirmary record (Phase 55)? | **No** in this flow; Phase 55 will add the link. A Health note is staff-restricted as in PV9. | SRS open 7 | Open |
| Q16 | PARTNER | Should a daily homework limit per division be enforced, or only warn? What number? | **Warn only**, no limit by default (the SRS example is 3 a day); the rule is a number or blank. | SRS open 10, US-30-07 | Open |
| Q17 | PARTNER | Online submission: from which class, and up to which? The SRS says "default Classes 6 to 10" in the story and "from class (default 6)" in the data. | **From Class 6 with no upper limit** (a setting); notebook below it. | SRS open 1, US-30-03, BR-30-10 | Open |
| Q18 | PARTNER | Which classes must get homework (for "No homework in 3 days")? Pre-primary usually has none. | **Class 1 and above**; Pre-primary never listed. | proposed; SRS US-30-07 | Open |
| Q19 | USER | Homework for an elective subject: only the students who take it (Flow 9 subject choices), or the whole division as the SRS says? For a child who joins or moves during the year: what old homework do they see? | Elective subject: only students who chose it; a mover sees homework posted since joining and anything still due. | SRS US-30-04 ("every parent of that division"), Flow 9 | Open |
| Q20 | PARTNER | May the covering teacher (Flow 13e) post homework or classwork for the covered period? May a class teacher post for a subject they do not teach? Who may write a note: a substitute? | Covering teacher: classwork and homework for the covered pair on that date only, no notes; class teacher: only own pairs; leaders: never. | SRS BR-30-09 | Open |
| Q21 | PARTNER | Who besides the author may edit or withdraw a homework (a Coordinator, the Principal)? Are families told when homework is withdrawn? | **Author only** (and Principal on request, logged); families that had opened it get one message. | SRS US-30-19, FR-30-17 | Open |
| Q22 | USER | "Missed in class": which attendance counts? And may classwork be added for a day already passed? | **Absent or Leave** on the taught day (daily) or in that period (period-wise); Late and Half day do not; classwork for today or up to **2 school days back**. | SRS US-30-02 | Open |
| Q23 | USER | Files and voice notes are simulated in the demo (names, sizes, durations, no content), as the Flow 9 and 13 papers. A real recorder and file store wait for the apps. OK? | **Yes.** | Flow 9, 13 decisions; 5 MB saved database | Open |
| Q24 | PARTNER | Due date on a Sunday or a holiday: refuse, warn or accept? | **Accept with a notice** naming the holiday. | SRS valid; proposed | Open |
| Q25 | USER | "Seen by parents": counted per child or per family; seen when the list opens or when a card is opened? | **Per child**, seen when the list showing the card is opened by any guardian; the teacher sees which guardian. | SRS US-30-04, FR-30-03, `homework_seen` | Open |
| Q26 | USER | The notification service (app push, fallback time, quiet hours) is Phase 29 (14a). How is 14b built before it exists? | A shared helper `notify` writes the outbox lines; the App step is skipped; WhatsApp then SMS (SMS when the demo number ends in 0), no quiet hours until 14a adds them; `heldForQuietHours` stays false. | SRS pre, FR-30-16; Flow 13 Q10 | Open |
| Q27 | USER | WhatsApp and SMS wording for a note, and whether it may name the child. | No note text and no child name outside the app; one neutral template (section 7); registration with DLT later. | BR-30-04; section 8 | Open |
| Q28 | PARTNER | Reply thread rules: does the second guardian see the first guardian's replies; may a reply be hidden; how many replies a day; who answers when the writer has left? | Both recipient guardians see the whole thread; nothing is deleted, the Principal may withdraw the note; **20 replies per guardian per note per day**; the class teacher answers for a writer who has left. | BR-30-11; US-30-14 | Open |
| Q29 | USER | A note that is Awaiting approval is edited: what happens to its open request? | The engine request is **withdrawn**, the edited note gets a **new request number**. | US-30-19; Flow 11 engine | Open |
| Q30 | USER | One approval request per note (per child) or one per batch? Bulk approve? | **One per note** (the title names the child); the Check tab has "Approve selected" that decides each request. | US-30-10; roles doc (bulk approve is future) | Open |
| Q31 | PARTNER | Templates: Gujarati and Hindi text; who writes them; one set per school or per section? Is a Gujarati font available on the schools' phones and laptops? | Coordinator edits one set per school; seed has English plus one Gujarati sample; the UI stays English (D2). | SRS US-30-09, FR-30-07 | Open |
| Q32 | PARTNER | Who may add or change note templates: the Coordinator only, or also teachers for personal use? | Coordinator and Principal only, one set per school; teachers pick, never edit. | SRS US-30-09 | Open |
| Q33 | USER | After a year is Closed, may parents still acknowledge a note or reply (BR-30-12 says read-only)? | **No**: read-only, with the line "This year is closed." | BR-30-12 | Open |
| Q34 | USER | A teacher who is also the parent (same mobile) of a child in the class: may they write a note about that child? | **No** (`OWN_CHILD`); the class teacher or another teacher writes it. | `isGuardianOf` pattern, Flow 13 R25 | Open |
| Q35 | PARTNER | Who may read notes on the student page and in the overview: the SRS lists the class teacher, Coordinators, Principal and "office staff with student rights". Trustees? Counsellor? Receptionist? | Class teacher (and co-class), Coordinator and Section Head in scope, Vice Principal, Principal and Administrative Officer; **not** Trustees, Counsellor, Receptionist, Accountant. | US-30-18, BR-30-02 | Open |
| Q36 | PARTNER + LEGAL | A teacher has a serious concern about a child (safety, abuse). Behaviour notes are not the channel. What does the school do, and may a note be turned into a counselling referral (Phase 56)? | No referral button in this flow; a banner on the Write a note form for Behaviour: "For safety or protection concerns, speak to the Principal." (wording for the school to confirm). | BR-30-08; section 8 | Open |
| Q37 | PARTNER | Is 10 students per note the right limit, and should a teacher be limited in notes per day? | 10 per note (setting); no daily limit; no alert. | SRS valid ("configurable") | Open |
| Q38 | USER | The SRS export of Phase 30 lost its flows after FL-30-03. Anything in FL-30-04 and later that the stories do not cover? | None assumed; re-export the SRS phase if a rule is missing. | SRS export | Open |
| Q39 | USER | The Principal changes the approval rule (for example turns the Behaviour check off) while notes are Awaiting approval. What happens to them? | They **stay Awaiting** until decided; the new rule applies to notes written afterwards (`needsApproval` is copied onto the note). | SRS US-30-11 | Open |
| Q40 | USER | A child moves from 5-A to 5-B: who sees the old notes? | The **current** class teacher sees all notes about the child this year; the writer keeps own notes. | US-30-15 | Open |
| Q41 | USER | Notes go to guardians "with app access". Our guardian flag "Receives messages" decides who gets WhatsApp and SMS in Flow 13. Same here? | In the app: every guardian of the family not blocked; WhatsApp and SMS: only "Receives messages" ticked. | US-30-20; Flow 13 Q9 | Open |

## 14. Suggested split into 14b-I, 14b-II and 14b-III, and dependencies on 14a and 14c
- **14b-I Homework and the parent Diary (screens b1 to b7, the Homework half of b21).** Rules row, homework, submissions, seen, review, Coordinator overview, parent Diary Homework with Missed in class, simulated attachments, seed. Tests: `src/domain/diary.test.ts` (pairs, due-date, limits, seen percent), `src/mock/diaryHomework.test.ts` (access, audience, submit and review states, withdraw, closed year, privacy of other divisions). Needs Flows 6, 7, 9, 13. Can start without 14a if Q26's default is accepted.
- **14b-II Notes to parents (b8 to b19).** Notes, templates, approval through the engine (needs the `student_note` action and person-level approvers: Q4), recipients and delivery, acknowledgement, thread, class teacher list and phone record, overview, Check before sending, rules card, the student page Notes tab, the guardian flag on the Family tab. Tests: `src/mock/diaryNotes.test.ts` (who may write, approval and return, maker never approves, recipients less blocked guardians, never text in SMS, never visible to another family or the Student workspace, withdraw, not seen). **Needs the Approvals engine change** and the Flow 9 Family tab change.
- **14b-III Behaviour log and Home (b20, b21).** Points (derived), lists, the `behaviourOf` hook, Home cards for Teacher, Coordinator, Principal and Parent. Needs 14b-II.
- **Not in any part:** the Student workspace Homework page (Q2), voice recording and real file storage, offline posting queue, push notifications, phone apps, real WhatsApp and SMS, parent-started notes (Q14), the cross-module student timeline (Q3), approver-on-leave hand-over, a limit on notes per teacher, the Nurse link (Q15), AI use of notes.
- **Dependencies on 14a (Circulars and chat, Phase 29):** (1) the notification service: channels, fallback time, quiet hours and the held flag on replies (Q26); (2) one shared `notify` helper and the template registry that 14b uses for the events of section 7; (3) the parent **Messages** page and any chat (Q14); (4) the Parent Home layout, menu "Diary" next to "Messages"; (5) whether the "Do not send notes" flag also silences circulars (Q8); (6) one shared guardian resolution `guardiansOf` with `receivesMessages` (Q41). 14b must not wait: it builds the helper in its own folder and hands it to 14a to merge.
- **Dependencies on 14c (Syllabus and lesson plans, Phase 31):** (1) the optional `syllabusTopicId` on homework and classwork (reserved, null in 14b); (2) the same teacher + division + subject pairs helper (`postablePairs`) should be shared; (3) classwork days may be shown as evidence of "taught" in 14c; (4) both add items to the Teacher menu and Daily group (`navigation.ts` lines of flow '14'): the owner orders them.
- **Build order suggestion:** 14b-I, then 14b-II, then 14b-III, with 14a's notification helper merged before or inside 14b-II.

## 15. Sources
- SRS (artifact `https://claude.ai/artifact/GitBF4DzsJvRrTLDLiu3h5`), Phase 30: US-30-01 to 20, FL-30-01 to 03 (the rest of the flows lost in the export), FR-30-01 to 18, BR-30-01 to 12, entities, validations, notifications, permissions, screens, open questions; Phase 29 (notification service, chat), 31 (lesson plans), 32 (Teacher app), 33 (Parent app), 34 (Student app), 39 (report card remarks), 55, 56, 68 as named in Phase 30.
- Repository: `AGENTS.md`, `PROJECT_STATE.md` (sections 2, 3, 5, 6, 7), `docs/rules/6-working-process.md`, `docs/flows/README.md`, the Flow 6, 7, 9, 11 and 13 briefs (especially `docs/flows/13-attendance-leave-proxy/0-requirements-student-attendance.md`), `docs/reference/{roles-and-approvals,data-dictionary,design-partner-questions,release8-feature-map,demo-cast}.md`, `src/app/navigation.ts`, `src/domain/approvals.ts`, `src/mock/{db,services,attendanceNotify,attendanceService,onlineService,substitutionCore,placementService}.ts`, `src/features/students/pages/StudentProfilePage.tsx`.
- Legal: carried from the Flow 13 brief section 8 (DPDP Act 2023, DPDP Rules 2025, TRAI DLT, WhatsApp Business) and the RTE Act 2009 section 17 (stated from the Act, not re-read); all marked unverified where it says so.

## 16. Lines for `docs/reference/design-partner-questions.md` (merged 2026-10-20 as #97 to #107, in the order below)
Format of that file: `| # | Flow | Question | What we built by default | Source | Status |`.
| # | Flow | Question | What we built by default | Source | Status |
|---|---|---|---|---|---|
| (next) | 14 | Can every subject teacher write notes to parents, or only the class teacher? Which note types need the Coordinator's check first (behaviour only, also academic concern, health)? | All subject teachers; Behaviour needs a check, the others do not. | Flow 14b brief, Q6, Q7 | Open |
| (next) | 14 | Who checks a behaviour note when the section has no Coordinator (Section Head, Vice Principal, Principal)? | Leader of the class's section, else Vice Principal, else Principal; never the writer. | Flow 14b brief, Q5 | Open |
| (next) | 14 | After how many school days without a reply is a note "not seen", who calls the parent, and may the teacher see the parent's number? | 2 school days; the class teacher, with the number masked, through the office. | Flow 14b brief, Q11, Q12 | Open |
| (next) | 14 | Separated parents: who decides and records that a parent must not get notes about the child (and should that also stop other messages)? On which paper? | Principal or Administrative Officer sets "Do not send notes" from a written instruction; notes only. | Flow 14b brief, Q8 | Open |
| (next) | 14 | From which class do students upload homework online, and which classes must always get homework (for the "no homework in 3 days" check)? | From Class 6; homework expected from Class 1. | Flow 14b brief, Q17, Q18 | Open |
| (next) | 14 | Should the school limit homework items per division per day, or only warn? | Warn only, no number set. | Flow 14b brief, Q16 | Open |
| (next) | 14 | May the teacher who covers a period post homework for it, and who may edit or withdraw a homework besides the writer? | Covering teacher for that day only; writer only. | Flow 14b brief, Q20, Q21 | Open |
| (next) | 14 | Does the school want points and "most appreciated / behaviour concerns" lists for students, and who sees them? | On, staff only, never to parents or students, Principal can switch it off. | Flow 14b brief, Q10 | Open |
| (next) | 14 | Which staff may read notes about a child (class teacher, Coordinator, Vice Principal, Principal, office)? Trustees? | Those five roles; not Trustees, Counsellor or Receptionist. | Flow 14b brief, Q35 | Open |
| (next) | 14 | A teacher has a safety or protection worry about a child: what does the school want teachers to do instead of writing a note? | Banner "speak to the Principal" on Behaviour notes; no referral button. | Flow 14b brief, Q36 | Open |
| (next) | 14 | May a parent reply more than once a day to a note, and who answers when the writing teacher has left? | 20 replies a day per parent per note; the class teacher answers. | Flow 14b brief, Q28 | Open |

## 18. Contract and routes as written (Flow 14b-I, 2026-10-20)
Coded in `src/api/dto/diary.ts` (DTOs), `src/api/endpoints/diary.ts` (RTK Query hooks), `src/app/router.tsx`, `src/app/navigation.ts`, `src/features/schools/pages/ActiveSchoolRedirect.tsx`. Where this section and section 12 differ, **this section is the contract**. Staff paths are under `/schools/:schoolId/diary`; errors are `{ code, message, fields? }`; every read carries `can` flags and a `readOnlyReason`. Dates `yyyy-mm-dd`, times `HH:MM`, `at` in epoch ms; no mobile number in any DTO.
Tags: `Homework` (lists, detail, submissions, overview, the parent's list), `Diary` (rules, Home cards, the parent's child chips). Post, edit, withdraw, review and submit invalidate both; saving the rules invalidates both; marking seen invalidates `Diary` only. The tags `ParentDiary` and `ParentHomework` exist in `baseApi.ts` but 14b-I does not use them; 14b-II adds `Notes`.

### Endpoints
| Hook | Method and path | Purpose (DTO in / out) | Errors |
|---|---|---|---|
| `useGetDiaryRulesQuery`, `useSaveDiaryRulesMutation` | GET, PUT `/rules` | Rules (3.1), all fields including the notes and behaviour settings: `DiaryRulesDto` → `DiaryRulesResultDto`. Only the Principal and the Administrative Officer save | `VALIDATION_ERROR` (`fields`), `NOT_ALLOWED` |
| `useGetDiaryHomeQuery` | GET `/home` | Home cards: `DiaryHomeDto` (`homeworkToReview` for a teacher, `divisionsWithNoHomework` for Coordinator and Section Head, else null) | |
| `useGetHomeworkOptionsQuery` | GET `/homework/options?date=` | The caller's pairs (own allocations covering the date, plus substitutions of that date), periods of the date, limits, `canPost`: `HomeworkOptionsDto` | |
| `useGetHomeworkWarningsQuery` | GET `/homework/warnings?divisionIds=a,b&type=&dueDate=` | Notices shown before posting (daily limit, holiday or Sunday due date): `HomeworkWarningsDto` | `VALIDATION_ERROR` |
| `usePostHomeworkMutation` | POST `/homework` | `HomeworkInputDto` (type, targets[], title, instructions?, dueDate?, taughtOn?, slot?, onlineSubmission, attachments, clientRequestId) → `HomeworkPostResultDto` (items, `message` "Posted to 38 students and their parents", warnings). One row per target, one batch | `NOT_ALLOCATED`, `VALIDATION_ERROR` (`title`, `dueDate`, `taughtOn`, `targets`), `DUE_PAST`, `FILE_INVALID`, `ATTACHMENT_LIMIT`, `ONLINE_NOT_ALLOWED`, `NO_STUDENTS`, `YEAR_CLOSED` |
| `useGetHomeworkListQuery` | GET `/homework?scope=mine\|class\|school&divisionId=&subjectId=&type=&status=&from=&to=&page=` | `HomeworkListDto` (tiles, rows with seen and submission figures, filter options, `hasClassTab`, `can.post`, `postReason`) | `NOT_ALLOWED` (scope not allowed) |
| `useGetHomeworkQuery` | GET `/homework/:homeworkId` | `HomeworkDetailDto`: header, `studentRows` (roll list with seen, guardian name, submission), history, `can { edit, withdraw, review, reviewAll, changeOnline }` | 404 |
| `useEditHomeworkMutation` | PUT `/homework/:homeworkId` | `HomeworkEditInputDto` (title, instructions, dueDate, onlineSubmission, attachments) → `HomeworkEditResultDto` (`dueDateChanged`) | `SUBMISSIONS_EXIST`, `DUE_PAST`, `NOT_EDITABLE`, `VALIDATION_ERROR`, `FILE_INVALID`, `ATTACHMENT_LIMIT`, `YEAR_CLOSED` |
| `useWithdrawHomeworkMutation` | POST `/homework/:homeworkId/withdraw` | `{ reason }` (5 to 300) → `WithdrawResultDto` (`notified` = families that had opened it) | `VALIDATION_ERROR` (`reason`), `NOT_EDITABLE` (already withdrawn), `NOT_ALLOWED`, `YEAR_CLOSED` |
| `useGetSubmissionQuery` | GET `/homework/:homeworkId/submissions/:studentId` | `SubmissionDto`: files, history, late, remark, previous and next child | `NO_SUBMISSION` (404) |
| `useReviewSubmissionMutation` | POST `/homework/:homeworkId/review` | `ReviewInputDto` (studentId, decision `reviewed` or `redo`, remark up to 200) → `ReviewResultDto` | `ALREADY_REVIEWED` (also when already Redo asked), `NO_SUBMISSION`, `NOT_ALLOWED`, `HOMEWORK_WITHDRAWN`, `YEAR_CLOSED` |
| `useReviewAllSubmissionsMutation` | POST `/homework/:homeworkId/review-all` | `{ remark? }` (default "Checked") → `ReviewAllResultDto` "All submissions marked reviewed" | `NOTHING_TO_REVIEW`, `NOT_ALLOWED`, `HOMEWORK_WITHDRAWN`, `YEAR_CLOSED` |
| `useExportSubmissionsMutation` | POST `/homework/:homeworkId/submissions/export` | Submission list as CSV: `DiaryExportDto` `{ fileName, csv }`, logged | `NOT_ALLOWED` |
| `useGetHomeworkOverviewQuery` | GET `/overview/homework?date=&classId=&subjectId=&page=` | `HomeworkOverviewDto`: 5 working days, tiles, homework by division and day, latest homework table, scope line, `can { export, openRules }` | `FUTURE_DATE`, `NOT_ALLOWED` |
| `useExportHomeworkRegisterMutation` | POST `/export/homework` | Body `{ date?, classId?, subjectId? }` → `DiaryExportDto` (homework register CSV, logged). Principal and Coordinator (scope) | `NOT_ALLOWED` |
| `useGetParentDiaryQuery` | GET `/parent/diary` | Child chips `{ studentId, name, divisionLabel, homeworkDue, newNotes (0) }`, own child first; `emptyText` when none: `ParentDiaryDto` | |
| `useGetParentHomeworkQuery` | GET `/parent/diary/homework?studentId=&type=&page=` | `ParentHomeworkListDto`: items newest first with `day`, `dueState`, `missedInClass`, `seen`, `submission`, `canSubmit`, `submitReason`; the page groups by `day` | 404 for another family's child |
| `useMarkHomeworkSeenMutation` | POST `/parent/diary/homework/seen` | `{ studentId, homeworkIds }` → `{ marked }`; writes the diary visit. The page sends only items with `seen: false` | 404 |
| `useSubmitHomeworkMutation` | POST `/parent/diary/homework/:homeworkId/submission` | `SubmitHomeworkInputDto` (studentId, files[] up to 5 photos or 1 PDF, up to 10 MB each, clientRequestId) → `SubmitHomeworkResultDto` (`message` "Photo uploaded. The teacher will review it.", `late`) | `SUBMISSION_NOT_ALLOWED`, `ALREADY_REVIEWED`, `FILE_INVALID`, `ATTACHMENT_LIMIT`, `HOMEWORK_WITHDRAWN`, `YEAR_CLOSED` |

Differences from section 12: the two CSV downloads of the register and the submission list are POST (they write `logEvent`, like 14a's `downloadUnread`); `/homework/warnings`, `/home` and `/homework/:homeworkId/submissions/export` are new; the overview takes `page` and `subjectId`. Notes, templates, behaviour, the student Notes tab and the `notes-block` endpoint are 14b-II and 14b-III and are not in the contract yet.

### Screens to routes to files
Pages are named exports, lazy loaded, one-line stubs until the UI sessions replace them. Staff folder `src/features/diary/pages/`, parent folder `src/features/parentDiary/pages/`.
| Screen | Route | Page file (export) | Roles |
|---|---|---|---|
| b1 Homework list | `/schools/:schoolId/diary/homework` | `HomeworkListPage.tsx` | Teacher, class teacher |
| b2 Post or edit | `/schools/:schoolId/diary/homework/new`, `/schools/:schoolId/diary/homework/:homeworkId/edit` | `PostHomeworkPage.tsx` | Teacher, covering teacher |
| b3 Detail and submissions (b4 review is a drawer on it) | `/schools/:schoolId/diary/homework/:homeworkId` | `HomeworkDetailPage.tsx` | Teacher, class teacher, leaders (read) |
| b5 Overview (Homework tab; `?tab=notes`, `check`, `behaviour` come later) | `/schools/:schoolId/diary` | `DiaryOverviewPage.tsx` | Coordinator, Section Head, Vice Principal, Principal, Administrative Officer |
| b15 Rules card (templates join in 14b-II) | `/schools/:schoolId/diary/rules` | `DiaryRulesPage.tsx` | Principal and Administrative Officer edit; others read |
| b6 Parent Diary (b7 submit is a drawer on it; `?studentId=` picks the child) | `/parent/diary` (inside `RequireParent`) | `ParentDiaryPage.tsx` | Parent |

Menu redirects (`ActiveSchoolRedirect.tsx`): `/school/diary` (`DiaryRedirect`: a teacher goes to `/diary/homework`, everyone else to `/diary`) and `/school/homework` (`HomeworkRedirect`). Menu: the Daily item "Homework and notes" opens `/school/diary`; the Teacher gets "Homework" (`/school/homework`) and "Notes to parents" (still planned); the Parent "Diary" opens `/parent/diary`; the Student "Homework" stays planned (Q2); a trustee's "Homework and notes" stays planned (no school workspace, as for circulars).


## 19. As built: 14b-I backend (2026-10-20)
Written by the backend session of 14b-I, after the contract (section 18) and before the UI. Code: `src/domain/diary.ts` (rules, checks, pairs, figures), `src/mock/diaryAccess.ts` (who may do what; `pairsOf`, shared with 14c), `src/mock/diaryHomeworkService.ts` (audience, post, edit, withdraw, seen, submit, review), `src/mock/diaryViews.ts` (DTOs, CSV), `src/mock/handlers/diary.ts` (routes), `src/mock/diarySeed.ts` (demo), tables in `src/mock/db.ts`. Tests: `src/domain/diary.test.ts` (28) and `src/mock/diaryHomework.test.ts` (71), run with `npm run test:flow -- 14b-I`. The shared delivery engine (`communicationDelivery.ts`) is reused for the guardians a homework reaches; homework is App only, so nothing goes to the outbox and no credits are used.

### Routes implemented
All 20 routes of section 18, exactly as listed there, plus nothing new. Fixed paths (`/homework/options`, `/homework/warnings`) are registered before `/homework/:hid`. Both CSV downloads and the seen call are POST and are logged. Parent routes copy `parentOpen` of 14a (a Parent workspace; the child must be one of the family's, else 404). Reading never changes data; only `POST /parent/diary/homework/seen` writes seen marks and the Diary visit.

### Decisions taken from the proposed defaults (no question was open on them)
Q16 warn only, no limit by default (`DAILY_LIMIT` warning, never blocks); Q17 online from Class 6; Q18 homework expected from Class 1; Q19 elective subject: only children who chose it, a mover sees what was posted since joining and anything still due; Q20 covering teacher posts for the covered pair on that date only (back-dated classwork uses the pairs of the day taught); Q21 edit by the author, withdraw by the author or the Principal (logged), only families that had opened it are told; Q22 Absent or Leave counts for Missed in class, classwork up to 2 school days back; Q23 files are metadata only; Q24 a Sunday or holiday due date is accepted with a notice; Q25 seen per child by any guardian, when the parent's list is opened.

### Differences from section 18
- Review states: `ALREADY_REVIEWED` is for a Reviewed row; a row in **Redo asked** answers 409 **`AWAITING_REDO`** ("This child was asked to redo it and has not sent it again."). Section 18 said `ALREADY_REVIEWED` for both.
- Withdrawing twice answers 409 **`ALREADY_WITHDRAWN`**, not `NOT_EDITABLE` (`NOT_EDITABLE` is for editing a withdrawn homework).
- `FUTURE_DATE` (400) is answered by `/homework/options` and `/overview/homework` for a date after today.
- A homework the caller may not see answers 404; a homework they may see but may not act on answers 403 `NOT_ALLOWED` (for example the class teacher who tries to review).
- `HomeworkEditResultDto` carries no `warnings`; the edit's due-date notice is the message.
- The parent list shows the latest **closed** year read only when no year is current (`readOnlyReason` "This year is closed."); `canSubmit` is false then. Every server text for a closed year is "This year is closed."
- `diaryVisits` is written by the seen call but is not seeded (14b-II seeds it for the "has not opened the Diary" list).

### Contract summary for the UI sessions
Error codes with the field the message belongs to (`fields` keys):
| Call | Code (status) | `fields` key |
|---|---|---|
| post | `VALIDATION_ERROR` (400) | `title`, `instructions`, `targets`, `dueDate`, `taughtOn`, `slot`, `type`, `attachments` |
| post, edit | `DUE_PAST` (400) | `dueDate` |
| post, edit | `FILE_INVALID`, `ATTACHMENT_LIMIT` (400) | `attachments` |
| post, edit | `ONLINE_NOT_ALLOWED` (400) | `onlineSubmission` |
| post | `NOT_ALLOCATED` (403), `NO_STUDENTS` (400) | `targets` |
| edit | `SUBMISSIONS_EXIST` (409) | `onlineSubmission` |
| edit | `NOT_EDITABLE` (409), `NOT_ALLOWED` (403) | none |
| withdraw | `VALIDATION_ERROR` (400) | `reason` |
| withdraw | `ALREADY_WITHDRAWN` (409), `NOT_ALLOWED` (403) | none |
| review | `VALIDATION_ERROR` (400) | `remark`, `decision` |
| review | `ALREADY_REVIEWED`, `AWAITING_REDO`, `HOMEWORK_WITHDRAWN` (409), `NO_SUBMISSION` (404), `NOT_ALLOWED` (403) | none |
| review all | `NOTHING_TO_REVIEW`, `HOMEWORK_WITHDRAWN` (409), `VALIDATION_ERROR` (`remark`) | `remark` |
| parent submit | `VALIDATION_ERROR` (400), `FILE_INVALID`, `ATTACHMENT_LIMIT` (400) | `files` |
| parent submit | `SUBMISSION_NOT_ALLOWED` (403), `ALREADY_REVIEWED`, `HOMEWORK_WITHDRAWN` (409) | none |
| any write | `YEAR_CLOSED` (409), `READ_ONLY` (403, Trustee), `NOT_ALLOWED` (403) | none |
| rules save | `VALIDATION_ERROR` (400) | one key per `DiaryRulesDto` field |
| overview, options | `FUTURE_DATE` (400) | none |

Things to build against: the page sends a fresh `clientRequestId` per form open (post) and per drawer open (submit); a repeat returns the first result. `can` and `readOnlyReason` on every read decide what is shown; hidden when the role never has it, disabled with the printed reason when the state blocks it. A 404 on a homework or child means "not found", never a permission message. `homeworkToReview` and `divisionsWithNoHomework` are null for roles with no card. The detail's `studentRows[].submission` is null for notebook homework. A submission's `files` hold names and sizes only. `seenPercent` is cut down (100 only when everyone has seen it) and null when nobody could see it. A homework withdrawn never appears in the parent's list.

### Demo and seed
Logins per page are in `docs/reference/login-details.md`. 30 homework and classwork items (28 homework, 2 classwork, 1 withdrawn, 5 online) of the last five school days across 19 divisions, 426 seen marks, 64 submissions in the states Submitted, Reviewed, Redo asked and Late; one classwork Aarav Sharma (2-A, period-wise) missed; a second demo parent, Sejal Parmar (9825070002, a child of 8-A). The `homework` table is about 68 KB of JSON; the whole seed is about 4.96 MB, which leaves little room under the saved-database limit (about 5 MB): 14c and later flows should not add more than a few tens of KB, or the circular deliveries (94 KB) and reads (68 KB) should be thinned.

### Known gaps
- Notes, templates, behaviour and the Notes half of Home (14b-II, 14b-III) are not built. `newNotes` on the parent chips is 0.
- No UI exists yet; the pages are the UI sessions' work.
- Only Isha Menon has a Teacher login for Bopal; other teachers' homework is posted by the seed through the real service as a login-less teacher. Tests give other staff a login on the fly.
- `diaryVisits` is not seeded. Homework seen by a second guardian of the same child is not recorded (one mark per child, by the first).
- `late` is fixed when a child submits; moving the due date later afterwards does not clear it (Q43).
- Attachments and uploads are names and sizes (Q23); there is no offline queue (`clientSubmittedAt` is stored as sent).

### New questions (section 13 style; the proposed default is what is built)
| # | Kind | Question | Proposed default | Source | Status |
|---|---|---|---|---|---|
| Q42 | USER | A child who was asked to redo never sends it again: may the teacher close it ("Accept as it is"), or does it stay Redo asked for ever? | **Stays Redo asked** (the teacher can only wait; the figures show it). | built in 14b-I, `AWAITING_REDO` | Open |
| Q43 | USER | The teacher moves the due date later after some work was marked Late: do those rows stop being Late? | **No**: Late is fixed at the moment of sending. | built in 14b-I | Open |
| Q44 | PARTNER | Until when may a parent still send online homework after the due date? | **Until the teacher reviews it**, always marked Late; no end date. | built in 14b-I, HW12 | Open |
| Q45 | USER | After the year is closed, should parents still read last year's homework? | **Yes, read only**, until a new year is current; then the Diary shows the current year only. | built in 14b-I, HW16 | Open |

### Lines for `docs/reference/design-partner-questions.md` (not merged; the user decides)
| # | Flow | Question | What we built by default | Source | Status |
|---|---|---|---|---|---|
| (next) | 14 | Until when may a parent send online homework after the due date, and may the teacher close a "redo" that the child never sent again? | Until the teacher reviews it, marked Late; a redo stays open. | Flow 14b brief, Q42, Q44 | Open |


## 20. Contract and routes as written (Flow 14b-II, 2026-10-20)
Coded in `src/api/dto/diaryNotes.ts` (DTOs), `src/api/endpoints/diaryNotes.ts` (RTK Query hooks), `src/app/router.tsx`, `src/app/navigation.ts`, `src/features/schools/pages/ActiveSchoolRedirect.tsx`, and two small additive edits to older contract files (below). Where this section and section 12 differ, **this section is the contract**; section 18 conventions apply unchanged (staff paths under `/schools/:schoolId/diary`, errors `{ code, message, fields? }`, every read carries `can` flags and a `readOnlyReason`, dates `yyyy-mm-dd`, `at` in epoch ms, `clientRequestId` on every creating call). **No full mobile number is in any DTO**; the two class teacher lists carry `maskedMobile` ("98250 XXXXX") only, as Q12 says. The rules (who may write, categories that need a check, "not seen" days, students per note, behaviour log switch) are the existing `DiaryRulesDto`; nothing new is added to it.
Tag: `Notes` (added to `baseApi.ts`). Every call that creates, edits, sends, decides or withdraws a note invalidates `Notes`, `Approvals` and `Diary` (the parent's child chips carry `newNotes`); a teacher's reply refreshes `Notes` only; "Informed by phone" refreshes `Notes` and `Diary`; the parent's acknowledge and reply refresh `Notes` and `Diary`; opening a note refreshes nothing. The write options provide `Notes` and `Diary`, so saving the rules refreshes them. A decision made in the Approvals inbox (`actOnRequest`) now also invalidates `Notes` and `Diary`.

### Endpoints
| Hook | Method and path | Purpose (DTO in / out) | Errors |
|---|---|---|---|
| `useGetNoteOptionsQuery` | GET `/notes/options?divisionId=` | What the write form needs: the divisions the caller may write for with the caller's part and the approver in words, the roll list of `divisionId` (the caller's own child is `selectable: false` with a reason), the five categories with `needsApproval`, `approvalBanner` and the standing `banner` (Behaviour: "For safety or protection concerns, speak to the Principal."), active templates of every language, `maxStudents`, limits, `canWrite` and `writeReason`: `NoteOptionsDto` | |
| `useWriteNotesMutation` | POST `/notes` | `NoteInputDto` (divisionId, studentIds[], category, text?, language?, voice?, clientRequestId) → `NoteCreateResultDto` (one `{ id, studentId, studentName, status, requestNo }` per child, `sent`, `awaitingApproval`, `message` "Sent to the parents of 3 students" or "Sent to the coordinator for a check"). One note and, when needed, one approvals request per child | `NOT_ALLOWED`, `OWN_CHILD`, `TOO_MANY_STUDENTS`, `STUDENT_NOT_IN_DIVISION`, `VALIDATION_ERROR` (`text`, `studentIds`, `category`, `divisionId`, `language`, `voice`), `YEAR_CLOSED` |
| `useGetNotesQuery` | GET `/notes?scope=mine\|class\|school&tab=sent\|waiting\|returned\|needs_reply&category=&status=&seen=&studentId=&divisionId=&page=` | `NoteListDto`: rows (`NoteRowDto`: student, division, category, status, 120 character `preview`, writer, `seen` = `seen`, `not_seen`, `phone` or `undelivered` for a Sent note, `seenBy`, `daysSinceSent`, reply figures, `needsReply`), `tabs` counts, filter options, `hasClassTab`, `can.write`, `writeReason`. `scope=class` is the list of b11 | `NOT_ALLOWED` (scope not allowed) |
| `useGetNoteQuery` | GET `/notes/:noteId` | `NoteDetailDto`: full text, voice, approval info (`ApprovalInfoDto` of 14a), approver names, returned and withdrawn data, recipients (guardian name, relation, channel, delivered or failed, `readAt`), `undelivered`, acknowledgements, the phone record, thread, history with the old text of every edit, `can { edit, send, withdraw, reply, decide, phone }` and the reasons `decideReason`, `replyReason`, `actionReason`, `readOnlyReason` | 404 |
| `useEditNoteMutation` | PUT `/notes/:noteId` | `NoteEditInputDto` (category, text?, language?, voice?) → `NoteEditResultDto` (`status`, `requestNo`, `message`). Awaiting note: the open request is withdrawn and a **new request is raised in the same call** (new number, Q29). Returned note: saved only, it stays Returned until **Send again** | `NOTE_NOT_EDITABLE`, `NOT_ALLOWED`, `VALIDATION_ERROR`, `YEAR_CLOSED` |
| `useSendNoteAgainMutation` | POST `/notes/:noteId/send` | A Returned note goes again through NT4: new request, or sent at once when its category no longer needs a check: `NoteSendResultDto` | `NOTE_NOT_EDITABLE` (also for an Awaiting or Sent note), `NOT_ALLOWED`, `YEAR_CLOSED` |
| `useDecideNoteMutation` | POST `/notes/:noteId/decision` | `NoteDecisionInputDto` (`approve` or `return`, reason 5 to 300 for return) → `NoteDecisionResultDto` ("Approved. Note sent to the parent."). Same effect as the decision on the note's request in the Approvals inbox | `SELF_APPROVAL`, `NOT_ALLOWED`, `REASON_REQUIRED` (`reason`), `ALREADY_DECIDED`, `REQUEST_CHANGED`, `YEAR_CLOSED` |
| `useApproveNotesMutation` | POST `/notes/decide-many` | "Approve selected" (Q30): `NoteDecideManyInputDto` (noteIds[], `approve`) → `NoteDecideManyResultDto` (`approved`, `failed[]` each with code and message, `message`). Each note's own request is decided; one failure never blocks the rest | `NOT_ALLOWED` |
| `useWithdrawNoteMutation` | POST `/notes/:noteId/withdraw` | `{ reason }` (5 to 300) → `NoteWithdrawResultDto` (`status` withdrawn, `notified` guardians). A note that was Awaiting ends Withdrawn with its request withdrawn and nobody told | `VALIDATION_ERROR` (`reason`), `NOT_ALLOWED`, `ALREADY_WITHDRAWN`, `YEAR_CLOSED` |
| `useReplyToParentMutation` | POST `/notes/:noteId/replies` | `NoteReplyInputDto` (text 1 to 1,000, clientRequestId) → `NoteReplyResultDto` (the reply, "Reply sent"). The writer, or the class teacher when the writer has left (Q28) | `NOTE_NOT_REPLYABLE`, `VALIDATION_ERROR` (`text`), `NOT_ALLOWED`, `YEAR_CLOSED` |
| `useInformByPhoneMutation` | POST `/notes/:noteId/phone` | `NotePhoneInputDto` (guardianId?, remark 5 to 300, onDate? default today, clientRequestId) → `NotePhoneResultDto` (`seen` becomes `phone`). One record per note | `VALIDATION_ERROR` (`remark`, `onDate`), `NOT_ALLOWED`, `NOTE_NOT_SENT`, `ALREADY_INFORMED`, `ALREADY_ACKNOWLEDGED` |
| `useGetNotesToCheckQuery` | GET `/notes/check` | `NoteCheckDto` (b14): waiting notes with the full text, writer, `canDecide`, `reason` ("You wrote this note. Someone else must approve it."), `decidable`, `scopeLine` | `NOT_ALLOWED` |
| `useGetNotSeenNotesQuery` | GET `/notes/not-seen?divisionId=` | `NotSeenDto` (b11): Sent notes with no acknowledgement after the rule's school days and no phone record, with guardian names and `maskedMobile`, `reminderSent`, `can.phone`, the divisions the caller may pick | `NOT_ALLOWED`, 404 (division) |
| `useGetFamiliesNotOpenedQuery` | GET `/notes/families-not-opened?divisionId=` | `FamiliesNotOpenedDto` (b11): children whose family has not opened the Diary for the rule's school days (`lastOpenedAt` null = never), from the `diaryVisits` table | `NOT_ALLOWED`, 404 (division) |
| `useGetNotesOverviewQuery` | GET `/overview/notes?month=yyyy-mm&classId=&category=&status=&page=` | `NotesOverviewDto` (b13): tiles (notes this month with appreciation and behaviour counts, acknowledged percent, not seen, waiting for approval), category counts, latest rows, scope line, `can { export, openRules, check }` | `NOT_ALLOWED` |
| `useExportNotesRegisterMutation` | POST `/export/notes` | Body `{ month?, classId?, category?, status? }` → `DiaryExportDto` (notes register CSV, **no note text**, logged). Principal and Coordinator in scope | `NOT_ALLOWED` |
| `useGetNoteTemplatesQuery` | GET `/templates` | `NoteTemplatesDto` (b15): all templates incl. inactive, `can.edit`, `readOnlyReason`, limits | |
| `useCreateNoteTemplateMutation` | POST `/templates` | `NoteTemplateInputDto` (category, language, text 8 to 300, active, clientRequestId) → `NoteTemplateDto` | `VALIDATION_ERROR` (`text`, `category`, `language`), `NOT_ALLOWED` |
| `useEditNoteTemplateMutation` | PUT `/templates/:templateId` | `NoteTemplateEditDto` (category, language, text, active) → `NoteTemplateDto`. Activate and deactivate use this call; a template is never deleted | `VALIDATION_ERROR`, `NOT_ALLOWED`, 404 |
| `useGetStudentNotesQuery` | GET `/students/:studentId/notes?yearId=` | `StudentNotesDto` (b18): year switcher (Closed years read only), count, by category, the notes with replies and Seen, `behaviourPoints` (null for roles that may not see it, or the log is off). A role that may not read notes gets 200 with `visible: false`, the card text in `hiddenText` and no notes | 404 |
| `useSetNotesBlockMutation` | PUT `/schools/:schoolId/students/:studentId/guardians/:guardianId/notes-block` (Flow 9 area, not under `/diary`) | `NotesBlockInputDto` (blocked, reason 5 to 200, letterRef?) → `NotesBlockResultDto` (`message`, the new `notesBlock`). Administrative Officer and Principal; logged; also invalidates `Families` and `Students` | `NOT_ALLOWED`, `VALIDATION_ERROR` (`reason`, `letterRef`), 404 |
| `useGetParentNotesQuery` | GET `/parent/diary/notes?studentId=&page=` | `ParentNotesListDto` (b16): Sent and Withdrawn notes to a recipient guardian only, newest first, `unacknowledged` for the "Notes (1)" tab; the withdrawn row has `text` null and `withdrawnText` | 404 for another family's child |
| `useGetParentNoteQuery` | GET `/parent/diary/notes/:noteId` | `ParentNoteDto` (b17): thread (`mine`, names only), acknowledgements, `canAcknowledge` and `acknowledgeReason`, `canReply` and `replyReason`, `repliesLeftToday`, `quietHoursLine`, `readLine` | 404 for any other note |
| `useMarkNoteOpenedMutation` | POST `/parent/diary/notes/:noteId/opened` | Marks the recipient `readAt` once (D3: a GET never changes data). The detail page calls it once on open. `{ ok: true }`, refreshes nothing | 404 |
| `useAcknowledgeNoteMutation` | POST `/parent/diary/notes/:noteId/acknowledge` | One tap, cannot be undone: `ParentAcknowledgeResultDto` | `ALREADY_ACKNOWLEDGED`, `NOTE_NOT_REPLYABLE` (withdrawn), `YEAR_CLOSED` |
| `useReplyToTeacherMutation` | POST `/parent/diary/notes/:noteId/replies` | `ParentReplyInputDto` (text 1 to 1,000, clientRequestId) → `ParentReplyResultDto` (also records an acknowledgement with source `reply`) | `NOTE_NOT_REPLYABLE`, `VALIDATION_ERROR` (`text`), `RATE_LIMIT` (429, 20 a day per guardian per note), `YEAR_CLOSED` |

Route order for the handler: the fixed paths `/notes/options`, `/notes/check`, `/notes/not-seen`, `/notes/families-not-opened`, `/notes/decide-many` are registered before `/notes/:noteId`. Common to every staff call: 403 `NOT_ALLOWED`, `READ_ONLY` (Trustee), the school lock codes of Flow 9, and 404 for a note, student or division the caller may not see. A parent call for a note that is Awaiting, Returned, of another family, or of a guardian with "Do not send notes" answers 404.

### Error codes and the field they belong to
| Call | Code (status) | `fields` key |
|---|---|---|
| write | `VALIDATION_ERROR` (400) | `text`, `studentIds`, `category`, `divisionId`, `language`, `voice` |
| write | `OWN_CHILD` (403), `TOO_MANY_STUDENTS` (400), `STUDENT_NOT_IN_DIVISION` (400) | `studentIds` (the message names the child) |
| write, edit, send, decide, withdraw, reply, acknowledge | `YEAR_CLOSED` (409) "This year is closed." | none |
| edit, send | `NOTE_NOT_EDITABLE` (409) | none |
| decision | `REASON_REQUIRED` (400) | `reason` |
| decision | `SELF_APPROVAL` (403), `ALREADY_DECIDED`, `REQUEST_CHANGED` (409) | none |
| withdraw | `VALIDATION_ERROR` (400) | `reason` |
| withdraw | `ALREADY_WITHDRAWN` (409) | none |
| reply (both sides) | `VALIDATION_ERROR` (400) | `text` |
| reply (both sides), acknowledge | `NOTE_NOT_REPLYABLE` (409) | none |
| parent reply | `RATE_LIMIT` (429) | none |
| phone | `VALIDATION_ERROR` (400) | `remark`, `onDate` |
| phone | `NOTE_NOT_SENT`, `ALREADY_INFORMED`, `ALREADY_ACKNOWLEDGED` (409) | none |
| template | `VALIDATION_ERROR` (400) | `text`, `category`, `language` |
| notes-block | `VALIDATION_ERROR` (400) | `reason`, `letterRef` |
| any | `NOT_ALLOWED` (403) | none |

### Approvals engine (for the backend)
New action `student_note` ("Note to parents"), amount-free, treated exactly like `circular` in `src/domain/approvals.ts` (`ACTION_TYPES`, `isPeopleAction`, a `DEFAULT_MATRIX` row, `noteLimitsOf` 5 to 300) with `approverIds` = the leaders in scope of the division, else the Vice Principal, else the Principal (Q4, Q5); the maker never approves; a Principal as writer goes to a Trustee. Request title "Behaviour note to parents · Aarav Sharma". The request detail needs no new DTO field: `detail` and `lines` (Student, Class, Category, Written by, Note) carry the full text and `recordHref` is the note's page (`/schools/:schoolId/diary/notes/:noteId`). `RequestTypeFilter` now has `'notes'` for the inbox category chip. The engine's `reject` maps to the note's `returned`.

### Changes to the older contract (additive, optional fields)
`src/api/dto/students.ts`: `GuardianDto.notesBlock?: GuardianNotesBlockDto | null` (present only for the Administrative Officer and the Principal; absent for every other role and never sent to a parent) and `FamilyTabDto.can.blockNotes?: boolean`. `src/api/endpoints/approvals.ts`: `actOnRequest` also invalidates `Notes` and `Diary`.

### Screens to routes to files
Staff folder `src/features/diary/pages/`, parent folder `src/features/parentDiary/pages/`, shared parts `src/features/diary/parts/`. Pages are named exports, lazy loaded, one-line stubs until the UI sessions replace them. Screens that are a tab or part of an older page are stub components in `parts/` that the older page mounts (listed under "Edits the UI sessions make").
| Screen | Route | File (export) | Roles |
|---|---|---|---|
| b8 Notes to parents | `/schools/:schoolId/diary/notes` | `pages/NotesListPage.tsx` (`NotesListPage`) | Teacher, class teacher; leaders may open it for `scope=school` |
| b9 Write a note (also edit) | `/schools/:schoolId/diary/notes/new`, `/schools/:schoolId/diary/notes/:noteId/edit` | `pages/WriteNotePage.tsx` (`WriteNotePage`) | Teacher, class teacher |
| b10 Note and thread | `/schools/:schoolId/diary/notes/:noteId` | `pages/NoteDetailPage.tsx` (`NoteDetailPage`) | Writer, class teacher, approver, leaders in scope (read) |
| b11 Notes for my class (b12 Informed by phone is a drawer on it) | `/schools/:schoolId/diary/notes/class` | `pages/ClassNotesPage.tsx` (`ClassNotesPage`) | Class teacher, co-class teacher (a leader when the division has no class teacher) |
| b13 Notes overview | `/schools/:schoolId/diary?tab=notes` | `parts/NotesOverviewTab.tsx` (`NotesOverviewTab`), picked by `DiaryOverviewPage` | Coordinator, Section Head, Vice Principal, Principal; Administrative Officer read |
| b14 Check before sending | `/schools/:schoolId/diary?tab=check` | `parts/NoteCheckTab.tsx` (`NoteCheckTab`), picked by `DiaryOverviewPage` | Named approvers, Principal |
| b15 Templates (the rules card is the existing page) | `/schools/:schoolId/diary/rules` | `parts/NoteTemplatesCard.tsx` (`NoteTemplatesCard`, props `{ schoolId }`) | Coordinator and Principal edit; others read |
| b16 Parent Diary: Notes | `/parent/diary/notes` (inside `RequireParent`; `?studentId=` picks the child) | `parentDiary/pages/ParentNotesPage.tsx` (`ParentNotesPage`) | Parent |
| b17 Note with Acknowledge and reply | `/parent/diary/notes/:noteId` | `parentDiary/pages/ParentNotePage.tsx` (`ParentNotePage`) | Parent |
| b18 Student page: Notes tab | `/schools/:schoolId/students/:studentId?tab=notes` | `parts/StudentNotesTab.tsx` (`StudentNotesTab`, props `{ schoolId, studentId, studentName }`) | Class teacher, Coordinator and Section Head in scope, Vice Principal, Principal, Administrative Officer; others see the card |
| b19 Family tab: Do not send notes | the Family tab of the same page | `parts/NotesBlockControl.tsx` (`NotesBlockControl`, props `{ schoolId, studentId, studentName, guardian, canBlock }`) | Administrative Officer, Principal |

Menu and redirects: the Teacher item "Notes to parents" now opens `/school/notes` (`NotesRedirect` in `ActiveSchoolRedirect.tsx`, to `/diary/notes`); the Daily item "Homework and notes" (`/school/diary`) is unchanged and the leaders reach `?tab=notes` and `?tab=check` from the tab strip of the overview; the class teacher reaches b11 from b8 (`hasClassTab`); the Parent menu keeps one "Diary" item (`/parent/diary`) and Notes is a tab of it. No new guard: the handlers answer 403 `NOT_ALLOWED` and the pages show the denied state.

### Edits the UI sessions make in existing files (listed, not done here)
- `src/features/students/pages/StudentProfilePage.tsx`: add `'notes'` to `TabId` and `TAB_IDS`, a "Notes" entry in the `Tabs` items, and `{tab === 'notes' && <StudentNotesTab schoolId={schoolId} studentId={s.id} studentName={s.name} />}`.
- `src/features/students/parts/FamilyTab.tsx` (the guardian rows): mount `<NotesBlockControl ... canBlock={data.can.blockNotes === true} />` on each guardian row (chip when `guardian.notesBlock` is set, switch and reason drawer when `canBlock`).
- `src/features/diary/pages/DiaryOverviewPage.tsx`: draw the tab strip (Homework, Notes, Check before sending) driven by `?tab=`; show a tab only when the role has it (`can.check` of the notes overview, the leader roles).
- `src/features/diary/parts/DiaryRulesView.tsx` (page `DiaryRulesPage`): mount `<NoteTemplatesCard schoolId={schoolId} />` under the rules card.
- `src/features/parentDiary/parts/DiaryTabs.tsx`: Notes becomes a link to `/parent/diary/notes` with the count `Notes (n)` from the chip's `newNotes`, and `ParentNotesPage` uses the same strip; both pages reuse `ChildChips`.
- `src/features/approvals/pages/ApprovalsPage.tsx`: the category chip `{ id: 'notes', label: 'Notes' }`, its empty text, and a panel that shows `lines` and a link to `recordHref` for `student_note`; `src/mock/handlers/approvals.ts` type filter for `notes` (backend).

### Decisions taken from the proposed defaults, and ambiguities with the default chosen
| # | Ambiguity | Default chosen (what the contract carries) |
|---|---|---|
| A1 | Section 12 has both `PUT /notes/:id` ("an Awaiting note first withdraws its open request") and `POST /notes/:id/send`. Does an edit raise the new request itself? | Edit of an **Awaiting** note raises the new request in the same call. Edit of a **Returned** note only saves it; **Send again** raises the request. If an edit changes the category so that no check is needed any more, the rules **now** decide and the note is Sent at once (result `status` `sent`). Differs from Q39 only for edits. |
| A2 | Q30 asks for "Approve selected" but section 12 has no endpoint | Added `POST /notes/decide-many` (approve only; a return needs its own reason). |
| A3 | A parent opening a note must set the recipient `readAt`, and D3 says a GET never writes | Added `POST /parent/diary/notes/:noteId/opened`, called once by the detail page. |
| A4 | Q12 says the class teacher sees a masked number; the 14b-I rule says no mobile number in any DTO | `maskedMobile` only (never the full number) in `NotSeenRowDto` and `FamilyNotOpenedRowDto`. Drop it if the user prefers names only. |
| A5 | "New" note for a parent when two guardians exist | New = **no guardian of the family** has acknowledged (this drives `unacknowledged`, the chip `newNotes` and the highlighted border). The second guardian still sees the Acknowledge button (`canAcknowledge` follows `youAcknowledged`). |
| A6 | Who sees the Check list | The caller's decidable notes first; the Principal and the Vice Principal also see the other waiting notes of their scope as rows with `canDecide: false` and a reason ("Waiting for the Coordinator."). The backend may narrow this; the DTO already carries both cases. |
| A7 | Student Notes tab for a role that may not read notes | 200 with `visible: false` and `hiddenText` (the card), never 403, never any note data. |
| A8 | The student tab shows "behaviour points for staff who may" but the log is 14b-III | `behaviourPoints` is derived from Sent notes (Appreciation +1, Behaviour -1) and is null for roles that may not see it or when `behaviourLogOn` is false. |
| A9 | Tabs of b8: where a note withdrawn by its writer before a decision, or a Sent note later withdrawn, appears | In the **Sent** tab with the Withdrawn status (filter `status=withdrawn` finds them). |
| A10 | Recipient status | `delivered` or `failed` only (the mock sends at once). |
| A11 | Phone record limits | One per note; remark 5 to 300; optional `onDate`; `ALREADY_INFORMED` on a second one. |
| A12 | Template text limits | 8 to 300 characters (the brief only says up to 300). |
| A13 | Field key for a student in a bad list (`studentIds.N` in section 12) | `studentIds` (one key, the message names the child). |
| A14 | Parent notes: inside the Diary page or its own route | Own routes `/parent/diary/notes` and `/parent/diary/notes/:noteId`, with Notes a tab link of the Diary page. |
| A15 | b13 and b14 have no route of their own | Tabs of `/schools/:schoolId/diary`; `DiaryOverviewPage` now picks the tab component by `?tab=` (a wrapper around the unchanged homework overview). |
| A16 | `GuardianDto` and `FamilyTabDto` live in Flow 9 | Two optional fields added (`notesBlock`, `can.blockNotes`); the Flow 9 mock keeps returning them absent until the 14b-II backend fills them. |

## 21. As built: 14b-II backend (2026-10-20)
Built by the backend pass after the screens. The contract is section 20 (it wins over section 12); nothing in the DTOs or hooks changed. Code: rules `src/domain/diaryNotes.ts` (37 tests); mock `src/mock/diaryNotesAccess.ts` (who may do what), `diaryNotesCore.ts` (lookups, approver choice, delivery), `diaryNotesService.ts` (write, edit, send again, decide, withdraw, replies, phone, templates, Do not send notes, parent side), `diaryNotesViews.ts` (lists, detail, Check, options, parent views), `diaryNotesReports.ts` (Not seen, families not opened, overview, CSV, student Notes tab), `diaryNotesSeed.ts`, `handlers/diaryNotes.ts` (all 26 routes, fixed paths before `/notes/:noteId`). Tests: `src/mock/diaryNotes.test.ts` (143) and `src/domain/diaryNotes.test.ts` (37); flow group `14b-II` in `scripts/test-flow.mjs`. DB version 33.

### What is where
- **Tables:** `notes` (one row per child; recipients, acknowledgements, replies and history are embedded in the row to stay under the saved-database limit), `noteTemplates`, and `GuardianRecord.notesBlocked`. Seen state, days since sent and behaviour points are never stored.
- **Approvals:** action `student_note` (type filter `notes` in the inbox, lines Student, Class, Category, Written by, Note; link "Open note"). The Principal or the leader decides in either place with the same effect. "Ask for information" is refused on a note (409 `NOT_SUPPORTED`): a note is approved or returned.
- **Flow 9:** `PUT /schools/:id/students/:sid/guardians/:gid/notes-block` (Principal and Administrative Officer only, logged); `notesBlock` and `can.blockNotes` appear in the Family tab for those two roles only.
- **Parent Diary:** `newNotes` on each child chip counts Sent notes no guardian of the family has acknowledged (A5), and is 0 for a blocked guardian.

### Decisions where the brief left a gap (default taken)
| # | Gap | Decision |
|---|---|---|
| B1 | The Trustee on notes calls | 403 `NOT_ALLOWED` on every notes call (Q35 default: no Trustee). |
| B2 | Parent message text (Q27 said no child name) | WhatsApp and SMS never carry the note text, category or surname; they name the child's **first name** and say to open the app (a parent with two children must know which one). Partner line #118. |
| B3 | Editing an Awaiting note | The open request is withdrawn and a new one raised in the same call (A1); if the edit makes the category not need a check, the note is sent at once. `REQUEST_CHANGED` is kept as a defensive answer. |
| B4 | Who releases the one reminder (BL6) | Released lazily when the class teacher opens the Not seen list (`GET /notes/not-seen`), once per note, never in quiet hours (held, so released on a later open). No note text. Partner line #121. |
| B5 | Parent reply during quiet hours | Stored with a `held` flag, hidden from staff and not notified until the branch quiet hours end. A teacher's reply and notifications during quiet hours are skipped, not queued. Partner line #119. |
| B6 | `approverText` | A generic phrase ("the coordinator", "the Principal", "a Trustee"), never a name. |
| B7 | Check before sending | The Principal and the Vice Principal also see waiting notes they cannot decide, with the reason ("Waiting for ..."); leaders see only the notes in their scope. |
| B8 | Overview counting | Sent and Withdrawn count as Sent, by the month of `sentAt` (or creation); `notSeen` counts inside the month window; the acknowledged percent counts buttons and replies only, never a phone record. |
| B9 | A note to a family whose guardians are all blocked or have no mobile | Saved Sent with no recipients and shown "Could not deliver" (`undelivered`); the writer, the class teacher and the office are told. Partner line #120. |
| B10 | Second withdraw | `ALREADY_WITHDRAWN` (409) is checked before the permission, so the writer gets the clear answer. |
| B11 | Rate limit | 20 parent replies per note per guardian per day (`RATE_LIMIT` 429). |
| B12 | Seen by phone | One record per note; does not count as acknowledged; turns to Seen if a guardian acknowledges later. |

### Not built (gaps)
- Import roll-back (`importService.rollBackReason`) does not look at notes yet.
- No real attachment upload for a voice note: only its name and length are kept (as in 14b-I).
- The reminder is lazy (no scheduled job); a real backend would run it on a timer.
- A parent reply held for the quiet hours shows to staff on the first read after the hours end (no push at that moment).

### Seed (Demo School Bopal)
16 templates (3 English per category and 1 Gujarati Appreciation) and 35 notes made by the real services (29 Sent, 4 Awaiting, 1 Returned, 1 Withdrawn) with 6 `student_note` requests (4 pending, 1 approved, 1 rejected), diary visits for the families and one group note to three students of 11-A. JSON of `notes` about 33 KB, `noteTemplates` about 4 KB, the whole seed about 5.11 MB (the storage budget test passes). Who sees what: `docs/reference/login-details.md`.

### Questions added (partner lines)
#118 first name in the parent message, #119 replies at night, #120 who is told when a note cannot be delivered, #121 one reminder after the not-seen days.

## 22. As built: 14b-III behaviour log and Home cards of notes (2026-10-20)

Screens b20 (Behaviour log) and the notes half of b21 (Home cards), with the pure hook `behaviourOf` for Flow 15. Screen docs: `b20-behaviour-log.md`, `b21-home-cards.md` (both have a "Built notes" part). Mock database DB version **34** (33 before: only the demo seed grew, no table was added).

### What is where
- Rules (pure, tested): `src/domain/behaviour.ts` (`pointOf`, `totalsOf`, `behaviourOf`, windows and months, `checkPeriod`, `mostAppreciated`, `behaviourConcerns`, `isRepeated`, the fixed texts).
- Contract: `src/api/dto/diaryBehaviour.ts`, `src/api/endpoints/diaryBehaviour.ts` (`getBehaviourLog`, `exportBehaviourLog`, `getStudentBehaviour`, `getNotesHome`); `NotesOverviewDto.can` gained `behaviour` (the tab strip shows the tab from it).
- Server: `src/mock/diaryBehaviour.ts` (log, CSV, one student, `behaviourOfStudent`), `src/mock/diaryNotesHome.ts` (Home figures), `src/mock/handlers/diaryBehaviour.ts`. Routes: `GET /schools/:schoolId/diary/behaviour`, `POST /schools/:schoolId/diary/export/behaviour`, `GET /schools/:schoolId/diary/students/:studentId/behaviour`, `GET /schools/:schoolId/diary/home/notes`.
- Screens: `src/features/diary/parts/BehaviourLogTab.tsx` (tab and standalone page `/schools/:schoolId/diary/behaviour`), `NotesHomeCards.tsx`, `src/features/parentDiary/parts/NewNotesHomeCard.tsx`; the Behaviour log switch of the Diary rules page is editable now.

### Decisions where the brief left a gap (default taken)
| # | Topic | Decision |
|---|---|---|
| C1 | Storage of points | Never stored (D4, A8): every figure is worked out from the Sent notes when read; a note that is withdrawn takes its point away, an Awaiting or Returned note gives nothing; two notes on one day both count. No table was added. |
| C2 | Who reads the log | The class teacher and co-class teacher (own division), a Coordinator or Section Head (scope), the Vice Principal and the Principal. The Administrative Officer, a Trustee, every other staff role and a parent get 403 `NOT_ALLOWED` (BL2, in line with B1 of 14b-II). A division out of scope is 403, one that does not exist 404. Partner line #123. |
| C3 | Who downloads | The Principal and a Coordinator or Section Head in scope (`can.export`); the Vice Principal and the class teachers read only, with the reason printed. The CSV has Student, Class, Appreciation notes, Behaviour notes, Points, Period and no note text, no parent name, no phone number; it is logged (PV10). |
| C4 | Switch off (Q10) | `behaviourLogOn` false: every call of the log answers 403 `LOG_OFF` (the Principal and the Administrative Officer see a Diary rules button), the student's Notes tab sends `behaviourPoints` null, the tab and the Class notes button disappear; notes are never deleted by the switch. The rules page preview says whether it is on. |
| C5 | Repeated | Two or more Behaviour notes in the period carry the tag "Repeated" (text). Each ranked list shows up to 10 children, most notes first, then points, then name. Partner line #124. |
| C6 | Period | Whole year, one term or one month, never a term and a month together (400 with `month`); a month must be yyyy-mm; a term must belong to the chosen year. The By month table always covers the whole year up to today and ignores the Period filter (a tap on a month sets it). Closed years show the same figures (BL5). |
| C7 | Child who moved | Counts where the child is now (Q40), in the division the child is enrolled in; a child with no enrolment is left out of the lists. |
| C8 | `behaviourOf` | `GET /diary/students/:studentId/behaviour` (`StudentBehaviourDto`) gives points, counts, points by term and the Sent notes of the term (day, category, point, writer; never the text); it honours the switch and the same role limits. The report card remarks screen of Flow 15 reads it. |
| C9 | Home figures | One call for every staff role; a field is `null` where the role has no card, and a role with no notes page gets every field null with 200. Reading it never writes (the one reminder of a note not seen is still released only from the Not seen list). The parent card reads `newNotes` of the Diary child chips, so no new parent call. |
| C10 | Seed history | `seedBehaviourHistory` in `diaryNotesSeed.ts` adds Sent notes of the months before the 30-day window through the real services (every division except 2-A, whose children are scripted): a few children praised, one or two with a Behaviour note decided by the class's approver, one concern that repeats. The Behaviour notes it makes are all decided, so the 4 Awaiting notes of 14b-II are unchanged. |

### Not built (gaps)
- The report card remarks screen itself (Flow 15) and a points trend chart; the log shows counts only.
- No browser check yet: widths 375, 768, 1440 and 1920 and Dark were not looked at (the pages follow the 14b-II layout classes and are covered by `src/features/diary/behaviour.ui.test.tsx` in jsdom only).
- The Class notes page asks the log once more to decide whether to show its button (one extra read).

### Questions added (partner lines)
#122 how points are counted (Appreciation +1, Behaviour -1, others 0), #123 who may read and download the behaviour log, #124 when a child is flagged as a repeated concern and what switching the log off does.
