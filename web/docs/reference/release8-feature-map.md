# Release 8 artifact: flow structure and UI description (reference only)

Source: `https://claude.ai/artifact/8EjPR2fVFnNRyMMuhN5kD4` ("School ERP Release 8", working HTML prototype, 4,007 lines, 89 views). Read in full on 2026-10-12: every `V.*` view, sign-in, workspace picker, shell, Management, Parent, Student, Staff and Driver apps, approvals engine.

**How to use this file.** It is a map of WHAT the artifact has and HOW each screen is laid out. It is NOT the field list. Fields, copy, rules and states come from our own requirements brief per flow (docs/rules/6-working-process.md) and the SRS; where the artifact differs, ours wins and the difference is reported as a question. Use it to check that no flow, screen or state is forgotten, and to copy the page structure.


## 0. Shell and patterns shared by every staff screen
- **App shell:** left sidebar (grouped menu from `navDef()`, badges for pending counts, "locked/next" step markers on setup steps), top bar (branch switcher for Trust and Group, academic year select, notification bell, workspace box with Switch workspace and Sign out, Reset demo data only in demo), content area.
- **Page head:** breadcrumb (branch or Trust, section), H1, one-line sub, right-side primary action, optional tag chip (phase).
- **Banners:** read-only banner (Trust view-only: "you can see everything but cannot change it"; closed academic year: "read-only, switch to current year"), no-branch empty state, no-year empty state with a "Go to academic years" button.
- **Overlays:** right Drawer for create/edit forms (with field errors, Save/Cancel), Modal for confirms (destructive confirm with reason; owner confirm with OTP), Toast for results.
- **Lists:** filter chips with counts, search, table with row click to detail, empty state with a next step, pagination (Previous/Next).
- **Status pills:** Success, Warning, Danger, Info, Neutral. **Approval-gated actions** raise a request (REQ-nnnn) instead of acting.
- **Step checklists:** Trust setup (Trust profile, Governance, Branches, Documents) and Branch setup (Branch profile, Assign Principal, Departments and heads, Add staff, Academic year, Classes and divisions, Subjects, Teacher allocation, Bell schedules, then Timetable); each step shows status (done, next, locked, needs attention), a one-line info, dependency order, and a Continue button to the next step.

## 1. Entry: sign-in and workspaces
| Screen | UI |
|---|---|
| Sign in | Two-column: dark brand side (logo, headline, bullet list), right card with mobile number, Send OTP, demo accounts list, "Create a Trust account (14-day trial)" |
| Enter OTP | 6-digit OTP, Verify, "Use a different number", error |
| Choose a workspace | List of the person's workspaces: label, role and level, arrow; one person can be Trustee, Principal, Teacher, Parent at once |
| Switch workspace | Menu from the workspace box with the same list, Sign out |
| Create Trust account | Name, mobile, OTP, Trust or Society name, registered-as select (Public Charitable Trust, Society, Section 8 Company), city |
| 404 | "Page not found", Go home |

## 2. Trust workspace
Menu: Trust, Group, Today, then the school menus for the selected branch.
| Flow / screen | UI description |
|---|---|
| Setup checklist (Trust) | Step list, "New branch" action, Continue to next step |
| Trust profile | Two cards: Legal entity (name, type, reg no., PAN, 12AB, 80G), Address and settings; Edit profile |
| Governance members | Table Member, Role, Access, Branches, Status; Invite member; row actions Resend, Edit, Make owner, Remove; "You" and "Invite pending" pills; Access levels card |
| Branches | Table Branch, Code, Boards and medium, City, Staff, Divisions, Academic year, Status; New branch; "Not created" state |
| Trust documents | Table Document, File, Uploaded, Status (deed, registration, 12AB, 80G, PAN) |
| Approval rules | Table Action, Up to this amount, Approver, Above it, OTP above; Delegation while away card (switch, person, until date); Save rules, Save delegation |
| Subscription and billing | Cards Status, Invoices (taxable, CGST 9% + SGST 9%, total), Payment method, Message credits (low state) |
| Group BI and controls | Branch comparison, group policies (locked "same everywhere" or "yes, with trustee approval"), exceptions, board resolutions (draft, passed) |
| White-label apps | Branding names/colours, build pipeline steps (To do, Done, Live), halt rollout |
| Integrations and API | Payment gateway, WhatsApp/SMS, GPS and gate devices, government systems, ad leads, Tally; connect, test, disconnect; API keys (create, revoke), webhook endpoints, test event |
| Approvals (Today) | Shared inbox with categories Admissions, Record corrections, Certificates to sign, plus fee requests; per row Open, Approve, Reject; badge count in sidebar |
| Management app (phone) | 3 tabs Today (collection by branch and mode, month, overdue, defaulters, "n approvals waiting"), Approvals (approve/reject with OTP), Dues (class bars, 60+ days) |

## 3. Principal workspace
Menu: Today (Approvals, Management app), Insights, Daily, Exams, Year-end, Departments, Student life, Fees, Students, Admissions, Branch setup, Records.
| Flow / screen | UI description |
|---|---|
| Branch setup checklist | Ten steps with info lines and Continue |
| Branch profile | Cards School, Identifiers (UDISE, affiliation), School profile (board packs table Classes, Board, Medium, What the pack sets up); Edit details, Archive branch |
| Leadership | Cards Principal (Assign/Replace), Vice Principal and section heads (Add leader, Remove), Past principals |
| Departments and designations | Department list with in-use switch and head; Designations table Designation, Level, Reports to, Default access, App login, Staff; Add department, Add designation, Reporting lines |
| Staff | Table Code, Name, Designation, Department, Mobile, Type, Joined, App access (Active, Invited, No login, Left); Import from Excel, Add staff; staff profile |
| Academic years | Year list, Make current, Close year, Reopen, Create; holidays list with "Load Gujarat list", Add, delete |
| Classes and divisions | Table Class, Board and medium, Divisions, Capacity, Class teachers; Create classes from profile, Add division; "All set" pill |
| Subjects | Class tabs, Subject and Code, periods per week; Add subject |
| Teacher allocation | Class tabs, Division and class teacher, subject-teacher cells, "missing" counts, teacher workload card; Fill empty cells automatically |
| Bell schedules | Schedule list (days, periods, breaks, lunch), New schedule, standard schedules |
| Timetable | Division tabs, grid, conflicts, Publish all complete, locked state until allocation and bells done |
| Activity log | Table When, Who, Action, Details; read only |
| Students list/profile/families/divisions/ID cards/certificates | see section 5 |
| Admissions: enquiries, applications, admission settings | see section 6 |
| Student attendance | KPI strip, division table (Class teacher, Marked, Students, Present, Absent, Leave, Late), long-absence list (n days in a row, "To call", "Parent contacted"), attendance rules (period-wise for classes 9-10, correction after day needs Principal approval), per-student year %; Send now, Save |
| Staff attendance and leave | Cards Waiting for approval, Recent and upcoming leave, Leave types; biometric import, Mark absent, Undo; LWP, late marks |
| Substitutions | Period, Class, Subject, Substitute; Auto-assign, Assign, Remove; "No free teacher: combine classes or use library period"; proxies this week |
| Circulars and notices | Table Sent, Circular, To, By, Channels, Read, Status; New circular (audience whole school, class, division, staff; delivery app then WhatsApp then SMS; read receipts) |
| Homework and notes (oversight) | Homework by division, latest homework with seen/submitted, check before sending, most appreciated, behaviour concerns (needs approval before sending) |
| Syllabus and lesson plans | Week selector, table Division, Subject, Teacher, Chapters done, Now teaching, Against plan (On track, Ahead, Behind by n, Not submitted); Approve, Return, Approve all |
| Exams and date sheet | Exam list (Term, Dates, Max marks, Counts in term as, Marks entered, Results, Status), date sheet per class with clash warning, hall ticket preview, seating plan (mix two classes per room, invigilator), term result formula, grading scale; Send date sheet to parents |
| Marks entry | Exam and class filter, table Division, Subject, Teacher, Entered, Class average, Status; Lock; moderation list just below pass mark with Give grace to all |
| Results to parents | Table Class, Students, Average, Below 33%, Published, Seen by parents; Publish all, Preview; re-check window and requests with Reply |
| Report cards | Class and term, table Division, Roll, Student, Overall, Grade, Attendance, Remark; Remark, View, Publish, Download all |
| Transfer certificates | Table Student, Class, Reason, Requested, Clearance (library, transport, fees), Fees, Status; New TC request; RTE 5(3) note |
| Promotion and new year | Class tabs, flagged students (Term 1, Attendance, Why flagged, Decision), class teacher review, Preview the run, Close year |
| Fees (oversight) | Fee dashboard, Defaulters, Receipts, Fee structures, Services, Concessions, Online payments (see section 7) |
| Insights | Dashboards and MIS, Reports and exports, Compliance centre, Tally sync, AI insights |
| Departments (student life and services) | Front office and gate, Library, Transport, Live tracking, Store, Expenses, IT lab, Facilities, HR, Payroll, Hostel, Health, Counselling, Houses/clubs/events, Canteen, Helpdesk and PTM (section 8) |

## 4. Teacher workspace
Web menu (My work): Teacher app, Marks entry, Houses clubs and events, My timetable, My classes, My class students, My profile. Phone app bottom tabs: Today, Attendance, Homework, Notes, More.
| Screen | UI description |
|---|---|
| Today | Greeting, periods for the day with class and room, proxy badge, pending tasks |
| Mark attendance | Class and period, list with Present/Absent/Leave/Late toggle, Mark all present, Submit; "Marked" or "Not marked" state; correction rules |
| Homework | Class and subject, Title, Details, Due, photo/PDF/voice note, submission by students photo (classes 6-10), Post to parents and students; review list Seen by, submitted, Mark all as reviewed |
| Notes | Category (appreciation, behaviour), template, To parents of, Send; behaviour needs approval |
| Messages | Chat threads with parents, quiet hours, new message |
| Leave of students | Approve/Reject parent leave requests |
| Syllabus step | Chapters done, now teaching, submit to coordinator |
| My timetable, My classes (Division, Subject, Periods per week, Room), My class students (Roll, Student, DOB, Parents, Mobile, Alerts) | Read-only lists |
| Marks entry | Exam and class, grid with absent flags, grace, Save and Submit |

## 5. Student records
| Screen | UI description |
|---|---|
| Students list | Filters (class, division, status), table Adm. no., Student, Class, Roll, DOB, Parent, Category, Documents, APAAR; pills RTE, Medical, Complete, Generated; Import from Excel, Add student; "Assign now" for unplaced |
| Add/Edit student drawer | Sections Student (name, gender, DOB, blood group, category, religion, mother tongue), Statutory (Aadhaar 12 digits, PEN 11, APAAR 12, CWSN type, medical alert), Parent/guardian (name, mobile, mother name and mobile, address); duplicate warning on same name and DOB; name/DOB change needs a correction request |
| Student profile | Header with name, adm no., class, primary parent; tabs Overview, Fees, Attendance and notes, Family, Enrolment history, Documents (n missing), Corrections and certificates; document verify, Remind parent, Request correction, Issue certificate, Change status |
| Families | Table Family, Guardians, Children, Address; siblings auto-linked by parent mobile |
| Divisions and roll numbers | Class tabs, unplaced students list, roll rule select, Balance divisions, Place automatically, Apply roll numbers, lock |
| ID cards | Layout and colour pickers, preview, print sheet export |
| Certificates | Table Serial no., Type, Student, Purpose, Language, Date, Status; Issue certificate (bonafide, character, study, DOB) with serial and QR |
| Import | Upload, column mapping, preview with errors, result |

## 6. Admissions (Officer, Counsellor, Receptionist, Principal)
| Screen | UI description |
|---|---|
| Enquiries | Stage board or list, source chips, "Follow-ups due (n)", Share enquiry link (QR), Add enquiry; detail with follow-up log |
| Applications | Seat availability strip per class (Seats, Continuing, New admitted, Offers held, RTE reserved, Available), stage chips, table Application, Child, Age on cut-off, Parent, Stage, Next step; Admission settings, Import RTE lottery list, New registration |
| Admission settings | Cards Admission cycle, Minimum age, RTE 25% quota, Status; "Admissions open" switch; Save |
| Approvals: Admissions | Open, Approve and send offer, Reject |
| Parent enquiry/registration/payment | Public form, documents, offer, payment |

## 7. Fees and accounts (Accountant; Cashier subset)
| Screen | UI description |
|---|---|
| Fee dashboard | Four KPI (Collected today by mode, Collected this year, Overdue with defaulters link, Next instalment), Collection by class bars, By receipt series, Needs attention, Latest receipts |
| Collect fees (counter) | Find student, ledger link, instalment picker "Collect up to", amount, concession, sibling note, mode (cash, UPI, cheque, card), Collect, receipt |
| Receipts | Date filter, table Receipt, Date, Student, Series, Mode, Amount, Status (Valid, Cancelled, Cheque bounced); receipt view with QR, cancel needs approval |
| Cheques | Table Received, Student, Cheque no., Bank, Cheque date, Amount, Status; Mark deposited, Cleared, Bounced (reverses receipt, adds charge), Deposit all |
| Day close | System totals by mode, cash count, remark, Close and lock, Reopen day |
| Defaulters | Min overdue filter, table Student, Class, Parent, Overdue, of which fine, Oldest due, Days; Demand notice, Send payment link, Collect, Ledger |
| Reminders and late fine | Late fine rule (switch, amount, grace), reminder schedule steps and channels, sent reminders log |
| Fee heads | Table Code, Fee head, Type, Billing, Paid into, Refundable, Used in; receiving accounts (holder, bank, IFSC, PAN, receipt series, last no.) |
| Fee structures | Year select, per class structure with instalments, locked when approved, "Above by / Within" vs last year, Submit for review, Copy, New |
| Services | Requests from parents (Approve, Reject), enrolments (Student, Service, Option, From, Till, Billed, Status), Enrol a student, Stop |
| Concessions | Rules (automatic, with approval) and manual grants (Student, Concession, Value, Source, Reason, Status); Grant a concession |
| Online payments | Settlements, Gateway settings, Recent orders (method, split), Webhook log, UPI Autopay mandates |
| Approval requests (maker view) | List of own requests with status and Info requested replies |
| Student fee ledger | Tab in student profile |
| Money out | Expenses and budgets (vouchers with approval, imprest, vendor bills with TDS, budget bars), Store and purchase (reorder, purchase request), Payroll (month, attendance based, send for approval, bank file, payslips, PF/ESI filing), Canteen and wallet |
| Reports and accounts | Reports and exports (module picker, filters, Excel/CSV/PDF, save view, schedule email), Tally sync (ledger mapping, month, XML preview, file, imported), Compliance centre |

## 8. Department workspaces
| Department | Screens and UI |
|---|---|
| Front office and gate (Front desk) | Tabs visitors (New visitor, Check out, photo, OTP), early pickups (New pickup, Verify and release with parent OTP), gate pass, call log, entries |
| Library | Issue a book (student, book), Return with fine to fee ledger, catalogue Add a book, rules, Remind all parents |
| Transport | Routes and stops with seat counts, crew and vehicle (fitness, insurance dates), allocation, fuel entries, jobs; Live tracking with alerts and Acknowledge |
| Driver and attendant app | Start trip, stop list with students, Reached this stop, Dropped toggle, SOS, English/Gujarati, expired vehicle certificate blocks trip |
| Hostel and mess | Rooms and beds, Allocate a bed, roll-call, outing pass with Verify and gate scan, mess purchase |
| Health and infirmary | Health records, New visit (sick bay, Back to class, Send home with parent message), camp results |
| Counselling and child protection | Confidential files (only Counsellor and Principal), sessions, incident, police report, next step |
| Houses, clubs and events | House points, club enrolment and members, events with duties and parent replies, achievements and certificates |
| Canteen and wallet | Scan or choose student, menu items, Charge, low balance, parent-set daily limit |
| Helpdesk and PTM | Tickets routed by department with deadline, Reply, Resolve, Escalated to Principal; PTM slot booking and remind parents |
| IT lab and facilities | Assets with tag and warranty, lab schedule, tickets; repairs, preventive schedule, safety certificates |
| HR | Vacancies, applicants, joining documents, probation, resignation, Relieve and settle |

## 9. Parent app (phone)
Bottom tabs: Home, Fees, Diary, Messages, More. Child chips switch the child. English and Gujarati toggle.
| Screen | UI description |
|---|---|
| Home | Greeting, total due now, Pay all, per-child cards (class, roll, due/overdue, attendance today), notifications |
| Fees | Instalment cards (Paid, Overdue, Due), line items, Pay up to selector, Pay now |
| Pay | Plan lines per child, total, method (UPI apps, card, net banking, EMI), Pay, processing, done with receipts |
| Receipts and receipt view | List, Download PDF |
| Services | Request a service (child, service and option, start month), billing note |
| UPI Autopay | Set UPI ID, limit, 24-hour notice, Pause |
| Diary | Segments Homework (seen, photo upload) and Notes (acknowledge) |
| Attendance | Month calendar with present/absent/leave, counts |
| Leave | Request (child, from, to, reason), history |
| Timetable | Day chips and periods |
| Messages | Circulars (read, respond) and chat threads with teachers (quiet hours) |
| Exams, hall ticket, result, report card | Exam list, ticket, marks, PDF |
| Bus | Live location, next stop, alerts |
| Life (wallet, health, PTM, helpdesk, events) | Wallet top-up and limits, health summary, slot booking, tickets, event replies |
| More | Profile, language, certificates, sign out |

## 10. Student and Staff apps
- **Student app tabs:** Today, Homework, Exams, Notices, Me. Today (periods, homework to do), Homework with Upload photo, Exams with hall ticket, result and report card, Notices, Me (class teacher, sign out); no fees or chat.
- **Staff app tabs:** Today, Tools, Leave, Notices, Tasks (any staff without a role app): own attendance, leave request, notices, assigned tasks.

## 11. Approvals engine (all roles)
- Maker raises REQ-nnnn; role decided by amount band per action (concession, cancel, refund, waiver, structure, purchase, expense, payroll); OTP when the amount is above the limit; maker can never approve; statuses Pending, Info requested, Approved, Rejected; delegation while away; every decision logged.
- UI: inbox grouped by category with "waiting for you" and "with others", detail with amount, reason, document, approve, reject (reason), ask for info; badge counts in sidebar; same in Management app.

## 12. Gaps we must still decide (report as questions, see docs/rules/6-working-process.md)
1. Cashier and Accountant menus differ; Cashier needs its own Home.
2. The artifact has no separate Vice Principal or Coordinator workspace; ours does (flows 6-8). Decide whether they use the Principal menu with a limited level.
3. Student and Staff apps are minimal in the artifact; our flow briefs decide the field list before building.
4. Biometric import, UPI Autopay and White-label builds depend on SRS phases not yet in a flow brief.
