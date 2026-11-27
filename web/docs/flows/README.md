# Flows: what the product does, in journey order

A **flow** is one connected piece of the product (for example "Login and access"). Each flow has a folder `docs/flows/<n>-<name>/` with:
- `0-requirements.md`: the brief (purpose, roles, upstream, data, downstream, rules, edge cases, decisions, API contract).
- `<screen no>-<screen-name>.md`: one doc per screen (who sees it, fields, validation, states, exact copy, role differences).

Screen docs were first written for a design tool. Read "states to draw" as "states to build" and "board" as "page or state". Their content (fields, rules, copy) is current.

Status here is a summary. The live status is in `PROJECT_STATE.md`.
Status key: **Built** = React pages + simulated API + tests exist. **Specified** = brief and screen docs exist, nothing built yet. **Not started** = nothing written.

## Cross-cutting
- Role menus: `src/app/navigation.ts` (built once per role; items point to `/planned/<slug>` until their flow ships).
- Roles, approvals and the shared Approvals inbox: [../reference/roles-and-approvals.md](../reference/roles-and-approvals.md).
- Cast of demo people: [../reference/demo-cast.md](../reference/demo-cast.md). Data fields: [../reference/data-dictionary.md](../reference/data-dictionary.md).
- Release 8 prototype feature map: [../reference/release8-feature-map.md](../reference/release8-feature-map.md).

## Roadmap
| No | Flow | Main roles | SRS phases | Status |
|---|---|---|---|---|
| 1 | **Login and access**: mobile + OTP, workspace choice, email sign-in option, invites, devices, privacy notice, parent consent, console sign-in with second step | everyone | 1, 24, 25, 34 | **Built** (screen 18 App unlock deferred) |
| 2 | **Organization onboarding**: a new Trust signs itself up in 3 steps (Trust, Owner, Review); plan and price are asked per school in flow 4 | Owner | 1, 23 | **Built** for path A (screens 1 to 8, 14) |
| 3 | **Owner first run**: Trust profile, legal documents, data processing agreement, governance members and invites | Owner, Full access, Approver, View only | 2 | Specified (13 docs) |
| 4 | **School setup and billing**: create schools, plan and payment per school, profile, identifiers, settings, leadership, mark Live, archive, subscription and billing page | Owner, Full access, Principal | 3, 4 | **Built** (screens 1 to 16) |
| 5 | **Departments and staff**: departments, designations, reporting lines, staff directory, documents, import | Principal, Administrative Officer, HR | 5, 6 | **Built** (screens 1 to 12 and import) |
| 6 | **Academic year, classes, subjects**: years, calendar, classes, divisions, streams, subjects, rooms | Principal | 7, 8 | **Built** (screens 1 to 16) |
| 7 | **Teacher allocation, bell schedule, timetable** | Principal, Coordinator | 9, 10 | **Built** (screens 1 to 6 and 8 to 18) |
| 8 | **Setup checklist and readiness**: Trust and school checklists read live from earlier flows | Trustee, Principal | 11 | **Built** (screens 1 to 6) |
| 9 | **Student records and import**: students, families, guardians, documents, import, divisions, roll numbers, corrections | Administrative Officer, Class teacher | 12, 13 | **Built** (screens 1 to 17) |
| 10 | **Enquiry, registration, admission, RTE** | Receptionist, Counsellor, Administrative Officer, Principal | 14, 15 | Specified (21 docs) |
| 10b | **ID cards and certificates** | Administrative Officer, Principal | 16 | **Out of scope for now** (user, 2026-10-18; specified, 12 docs, not planned; start only if the user asks) |
| 11 | Fee structure, concessions, approvals (Approvals inbox and rules) | Trustee, Principal, Accountant | 17, 18, 21 | **11a and 11b built** (screens 1 to 24; see below) ([brief](11-fee-structure-concessions-approvals/0-requirements.md)) |
| 12 | Fee collection, receipts, online payment, dues | Cashier, Accountant, Parent | 19, 20, 22 12a built and verified; 12b and 12c wait for the go-ahead ([brief](12-fee-collection-receipts-dues/0-requirements.md)) |
| 13 | Student and staff attendance, leave, proxy | Teacher, Staff | 26 to 28 | **13a built** (staff leave, screens 1 to 9, 2026-10-19), **13d built** (staff attendance, 2026-10-19) and **13e built** (proxy and substitution, screens e1 to e9, 2026-10-20) and **13b built** (student marking and registers, screens b1 to b8, 2026-10-19) and **13c built** (student leave, parents, alerts, long absence, screens c1 to c8 plus c9 changes, 2026-10-19); [13-attendance-leave-proxy/0-requirements.md](13-attendance-leave-proxy/0-requirements.md); **13f built** (period-wise attendance, subject-wise attendance, opening attendance, screens f1 to f5, 2026-10-20) |
| 14 | Circulars, homework, lesson plans | Teacher, Parent | 29 to 31 | **14a-1, 14a-2, 14b-I, 14b-II, 14b-III (behaviour log, notes Home cards), 14c-1, 14c-2 and 14c-3 (lesson plans) built (2026-10-23, uncommitted); 14a-3 school calendar has its contract and screen docs (2026-10-23, section 22 of the 14a brief) but is not built; 14a-4 chat built (2026-10-23), so all of Flow 14 is built; checks left**; briefs: `docs/flows/14-communication-diary-syllabus/` 14a circulars, polls, consent, calendar, chat (SRS 29), 14b homework, diary, notes (SRS 30), 14c syllabus and lesson plans (SRS 31); all questions open with defaults, partner lines #86 to #134 |
| 15 | Exams, marks, results, report cards | Teacher, Exam cell, Parent | 36 to 40 | **15a-1 and 15b-1 built 2026-10-24 (DB 39); 15a-2 built 2026-10-24 (DB 40, date sheet, hall tickets, parent and student Exams tab); 15b-2 built 2026-10-24 (DB 41, lock and unlock, change after lock, grace, register, marks settings); 15a-3 built 2026-10-25 (DB 42); 15c-1 built 2026-10-26 (DB 43, results to parents, acknowledgement, tracker, re-checks, guardian result limit); 15c-2 to 15c-4 not built** ([README](15-exams-marks-results/README.md): 15a, 15b, 15c briefs, 9 parts, about 154 hours) |
| 16 | Transfer certificates, promotion, year rollover | Principal | 41, 42 | Not started |
| 17+ | Apps (Parent, Student, Teacher, Staff, Driver, Management), department modules (43 to 60), compliance and reports (61 to 64), scale (65 to 68) | various | | Not started |

SRS phases not yet placed in a flow: 32, 33, 35. Check them against the SRS before flow 13.
Platform console screens (organizations list, create, suspend, support) are specified in `_platform-console-later/` and built after the client flows.

Build order follows dependencies, so flows are built 2, 3, 4, ... in order (each one needs the data of the one before). The order may change when the user says so; record the change in PROJECT_STATE.md.

## Flow 1: Login and access (built)
Source: [1-login-and-access/0-requirements.md](1-login-and-access/0-requirements.md). Code: `src/features/auth`, `src/features/account`, `src/features/console`, `src/mock/handlers/{auth,console}.ts`, `src/api/endpoints/auth.ts`.

How a person gets in:
1. **Sign in** (mobile) → code sent by SMS (also WhatsApp on resend) → **Enter OTP** (auto-submits at 6 digits).
2. After a correct code the app asks, in this order (`nextAuthPath`): **Privacy notice** (first time or new version) → **Who is using the app?** (one number shared by a student login and a parent) → **Choose workspace** (2 or more active roles; the last used is listed first) → **Parent consent** (parents, first time) → **Home**.
3. A person whose every workspace is paused sees **Access is paused**.
4. **Email sign-in** exists for organizations that turn it on (Kiran Desai in the demo). 5 wrong passwords lock the account for 15 minutes; **Forgot password** always answers the same; the reset link works once for 30 minutes.
5. **Invite link** (valid 7 days) opens with the mobile fixed; the code goes to that number only.
6. **Platform console** uses email + password and then a second step (authenticator code, SMS fallback or a one-time backup code); the first sign-in sets up the authenticator and shows 10 backup codes.
7. Anywhere: **Session expired** (idle 12 h on web, signed out from Devices, log out everywhere, admin), **Account locked**, **Page not found**.
8. Signed in: the account menu (bottom of the sidebar) switches workspace without a new code, opens **My profile** and **Devices** (sign out one device or log out everywhere), and signs out.

Security rules built in the mock: OTP 6 digits, valid 5 min, 5 wrong tries → 15 min block, resend after 30 s, 5 codes per hour per number; same answer for unknown account vs wrong password on email sign-in; a new device sends an SMS alert; console locks after 5 wrong second-step codes.

| # | Screen | Route | Page file | Screen doc |
|---|---|---|---|---|
| 1 | Sign in (mobile) | `/sign-in` | `auth/pages/SignInMobilePage.tsx` | 1-sign-in-mobile.md |
| 2 | Enter OTP | `/sign-in/otp` | `EnterOtpPage.tsx` | 2-enter-otp.md |
| 3 | Choose workspace | `/workspaces` | `ChooseWorkspacePage.tsx` | 3-choose-workspace.md |
| 4 | Access paused | `/access-paused` | `AccessPausedPage.tsx` | 4-access-paused.md |
| 5 | Sign in with email | `/sign-in/email` | `SignInEmailPage.tsx` | 5-sign-in-email.md |
| 6 | Forgot password | `/forgot-password` | `ForgotPasswordPage.tsx` | 6-forgot-password.md |
| 7 | Reset link sent | `/forgot-password/sent` | `ResetLinkSentPage.tsx` | 7-reset-link-sent.md |
| 8 | Set new password | `/reset-password?token=` | `SetNewPasswordPage.tsx` | 8-set-new-password.md |
| 9 | Account locked | `/account-locked?type=&retry=` | `AccountLockedPage.tsx` | 9-account-locked.md |
| 10 | Invite landing | `/invite/:token` | `InviteLandingPage.tsx` | 10-invite-landing.md |
| 11 | Devices | `/devices` | `account/DevicesPage.tsx` | 11-devices.md |
| 12 | Session expired | `/session-expired` | `SessionExpiredPage.tsx` | 12-session-expired.md |
| 13 | Parent consent | `/consent` | `ParentConsentPage.tsx` | 13-parent-consent.md |
| 14 | Console sign-in | `/console/sign-in` | `console/ConsoleSignInPage.tsx` | 14-console-sign-in.md |
| 15 | Console second step | `/console/two-step` | `ConsoleTwoStepPage.tsx` | 15-console-two-step.md |
| 16 | Who is using the app? | `/who-is-using` | `WhoIsUsingPage.tsx` | 16-who-is-using.md |
| 17 | Privacy notice | `/privacy-notice` | `PrivacyNoticePage.tsx` | 17-privacy-notice.md |
| 18 | App unlock | (phone apps) | **deferred** with the mobile apps | 18-app-unlock.md |
| 19 | Console authenticator setup | `/console/setup` | `ConsoleSetupPage.tsx` | 19-console-authenticator-setup.md |
| 20 | Account menu, switch workspace | sidebar menu | `components/layout/AccountMenu.tsx`, `account/ProfilePage.tsx` | 20-account-menu-switch-workspace.md |
| 21 | Page not found | any unknown path | `NotFoundPage.tsx` + `NotFoundRoute` | 21-page-not-found.md |

Also built as placeholders: `/home` (role landing with the roadmap of its menu), `/planned/:slug` ("Planned, not built yet", names the flow), `/console` (console landing).

## Flow 2: Organization onboarding, path A (built)
Source: [2-organization-onboarding/0-requirements.md](2-organization-onboarding/0-requirements.md) (API contract in section 16, decisions and open points in section 17). Code: `src/features/onboarding`, `src/mock/handlers/onboarding.ts`, `src/api/endpoints/onboarding.ts`. Billing moved to flow 4.

How a new Trust gets in: **Start** (mobile) → code (the sign-in code card, reused) → **Resume** if a draft exists for the number → **Trust** (name, city, PAN) → **Owner** (name, email; the verified mobile is read-only) → **Review** (terms, no price; the free trial starts when the first school goes Live) → **Welcome**. Every step saves a draft kept 1 year; no sidebar anywhere in this flow. A school whose subscription ended lands on **Payment is needed** after sign-in (ask an Owner to pay from Subscription and billing).

| # | Screen | Route | Page file |
|---|---|---|---|
| 1 | Start your Trust | `/start` | `onboarding/pages/StartPage.tsx` |
| 1b | Enter code | `/start/otp` | `EnterSignupOtpPage.tsx` (uses `auth/OtpEntryCard.tsx`) |
| 2 | Resume your setup | `/start/resume` | `ResumeDraftPage.tsx` |
| 3 | Trust basics | `/start/trust` | `TrustBasicsPage.tsx` |
| 4 | Owner details | `/start/owner` | `OwnerDetailsPage.tsx` |
| 5, 6 | Plan, Add-ons and price | moved to flow 4 (New school, Plan step) | removed |
| 7 | Review and start | `/start/review` | `ReviewPage.tsx` |
| 8 | Welcome, trial started | `/start/welcome` | `WelcomePage.tsx` |
| 14 | Payment is needed | `/payment-needed` | `PaymentNeededPage.tsx` |
| 15 | Error states | inside screens 1, 3, 4, 6, 7 | |

Shared pieces added by this flow: `components/layout/WizardLayout.tsx` (header, stepper, card), `features/onboarding/{WizardActions,useWizard}`, `features/auth/OtpEntryCard.tsx`.

## Flow 3: Owner first run (built)
Source: [3-owner-first-run/0-requirements.md](3-owner-first-run/0-requirements.md) (API contract in section 12, decisions and open points in section 13). Code: `src/features/trust`, `src/mock/handlers/trust.ts`, `src/api/endpoints/trust.ts`, `src/domain/{access,documents,india}.ts`.

After Welcome the Owner works through the **Setup checklist** (6 steps: profile, members, schools, documents, agreement, first school Live; a step is locked until what it needs is done). **Trust profile** is two read-only cards with Edit profile in a drawer. **Trust documents** lists what the registration type needs (Trust, Society or Section 8 Company), with status and history; uploads need the consent tick. **Data processing agreement** is accepted online by an Owner. **Governance members** invites, edits, resends, removes, and makes a second Owner with a code. **Home** differs by access level (Owner and Full access see setup reminders; Approver sees "Waiting for you"; View only sees a read-only summary).

| # | Screen | Route | Page file |
|---|---|---|---|
| 1 | Setup checklist | `/trust/setup` | `trust/pages/SetupChecklistPage.tsx` |
| 2 | Trust profile | `/trust/profile` | `TrustProfilePage.tsx` |
| 3 | Edit Trust profile | drawer on 2 | `trust/parts/EditProfileDrawer.tsx` |
| 4 | Trust documents | `/trust/documents` | `TrustDocumentsPage.tsx` |
| 5 | Upload document | drawer on 4 | `parts/UploadDocumentDrawer.tsx`, `parts/DocumentHistoryModal.tsx` |
| 6 | Data processing agreement | `/trust/agreement` | `AgreementPage.tsx` |
| 7 | Governance members | `/trust/members` | `MembersPage.tsx` |
| 8, 9 | Invite member, Edit member | drawer on 7 | `parts/MemberFormDrawer.tsx` |
| 10 | Make owner | dialog on 7 | `parts/MakeOwnerModal.tsx` |
| 11 | Remove member | dialog on 7 | `parts/RemoveMemberModal.tsx` |
| 12 | Home by access level | `/home` (trustee workspaces) | `TrustHomePage.tsx` |

Shared pieces added by this flow: kit components `Radio` / `RadioGroup`, `FileField`, `ProgressBar`, `KeyValueList`; `RequireTrust` guard; route-level lazy loading of every page in `app/router.tsx`.

## Flow 4: School setup (built)
Source: [4-school-setup/0-requirements.md](4-school-setup/0-requirements.md) (build decisions in section 13, API contract in section 14). Code: `src/features/schools`, `src/mock/handlers/schools.ts`, `src/api/endpoints/schools.ts`, `src/api/dto/school.ts`, `src/domain/school.ts`.

The Owner or Full access trustee lists the Trust's schools, adds one in a 5-step wizard (Basics, School profile with class ranges per board and medium, Identifiers, Plan, Review and pay with what the board pack loads), then opens the **School profile** (six cards), edits details in a drawer, sets timings and number formats in **School settings**, and names the Principal and other leaders in **Leadership** (replace on a chosen date, cancel a planned handover). **Mark Live** needs the UDISE code, the setup checklist and a Principal; **Archive** (Owner only) is blocked while students or dues are active. A Principal opens the same school from the school menu and may change contact details, timings and non-Principal leaders only; Approver and View only get read-only screens.

| # | Screen | Route | Page or part file |
|---|---|---|---|
| 1 | Schools list | `/schools` | `schools/pages/SchoolsListPage.tsx` |
| 2 | New school: Basics | `/schools/new/basics` (no sidebar) | `NewSchoolBasicsPage.tsx`, `parts/NewSchoolFrame.tsx` |
| 3 | New school: School profile | `/schools/new/profile` | `NewSchoolProfilePage.tsx`, `parts/ClassRangesEditor.tsx` |
| 4 | New school: Identifiers | `/schools/new/identifiers` | `NewSchoolIdentifiersPage.tsx` |
| 4b | New school: Plan | `/schools/new/plan` | `NewSchoolPlanPage.tsx`, `features/billing/parts/OrderEditor.tsx` |
| 5 | New school: Review and pay | `/schools/new/review` | `NewSchoolReviewPage.tsx`, `features/billing/parts/PayPanel.tsx` |
| 6 | School profile | `/schools/:schoolId` (menu: `/school/profile`) | `SchoolProfilePage.tsx` |
| 7 | Edit school details | drawer on 6 | `parts/EditSchoolDrawer.tsx` |
| 8 | School settings | `/schools/:schoolId/settings` | `SchoolSettingsPage.tsx` |
| 9 | Leadership | `/schools/:schoolId/leadership` (menu: `/school/leadership`) | `LeadershipPage.tsx` |
| 10, 11 | Assign Principal, Replace Principal | drawer on 9 | `parts/PrincipalDrawer.tsx` |
| 12 | Add leader | drawer on 9 | `parts/LeaderDrawer.tsx`, `parts/RemoveLeaderModal.tsx` |
| 13 | Mark Live | dialog on 6 | `parts/GoLiveModal.tsx` |
| 14 | Archive and Restore | dialog on 6 | `parts/ArchiveModal.tsx` |
| 15 | Subscription and billing | `/trust/billing` | `features/billing/pages/BillingPage.tsx`, `parts/InvoiceDrawer.tsx`, `CancelPurchaseModal.tsx`, `EnterpriseRequestModal.tsx` |
| 16 | Pay (first payment, renewal, restore) | `/trust/billing/pay/:schoolId` | `features/billing/pages/PayPage.tsx` |
| (Home) | Principal Home: school summary card | `/home` (Principal workspace) | `parts/SchoolSummaryCard.tsx` |

Shared pieces added by this flow: `RequireSchoolArea` guard (trustee or school workspace), `WizardLayout` `steps` / `homeTo` props, `WizardActions` and `QueryState` moved to `components/layout`, `FileInfo` type of `FileField`, `resolverFor` (zod schema as a form resolver), the `Tabs` baseline fix (no vertical scrollbar).

## Flow 5: Departments and staff (built)
Source: [5-departments-and-staff/0-requirements.md](5-departments-and-staff/0-requirements.md) (build decisions and open questions in section 13, API contract in section 14). Code: `src/features/staff`, `src/mock/handlers/staff.ts`, `src/mock/staffService.ts`, `src/mock/staffSeed.ts`, `src/api/endpoints/staff.ts`, `src/api/dto/staff.ts`, `src/domain/staff.ts`, `src/lib/validationStaff.ts`.

A new school loads the 14 standard departments and 67 designations (Hostel is off for a day school). The Principal, an Administrative Officer or a trustee with edit access turns departments on or off, renames or adds them, names a head, and adds or changes designations (level, reports to, default access role, teaching, police verification), with a **Reporting lines** tree. The **Staff** list has counts, filters, search and paging; **Add staff** is one drawer in three parts (person, job, app access and identity) with a live mobile check, an offer to add a person who already works in another school of the Trust, and a "Shared number" option for people without their own phone. The profile has Details, Job, Documents and Access tabs; PAN and Aadhaar are masked and each Show is logged. Status goes Active, On notice, Left (a Left record is read-only and can be reinstated for 7 days), and **Import from file** checks a CSV before it imports. Every staff member sees their own record under **My profile** and can ask HR for a correction.

| # | Screen | Route | Page or part file |
|---|---|---|---|
| 1 | Departments and designations | `/schools/:schoolId/departments` (menu: `/school/departments`) | `staff/pages/StructurePage.tsx` |
| 2 | Add or rename department | drawer on 1 | `parts/DepartmentDrawer.tsx`, `parts/ConfirmDeleteModal.tsx` |
| 3 | Add or edit designation | drawer on 1 | `parts/DesignationDrawer.tsx` |
| 4 | Reporting lines | dialog on 1 | `parts/ReportingLinesModal.tsx` |
| 5 | Set head of department | drawer on 1 | `parts/HeadDrawer.tsx` |
| 6 | Staff list | `/schools/:schoolId/staff` (menu: `/school/staff`) | `staff/pages/StaffListPage.tsx`, `parts/StaffBadges.tsx` |
| 7 | Add or edit staff | drawer on 6 and 8 | `parts/StaffFormDrawer.tsx` |
| 8 | Staff profile | `/schools/:schoolId/staff/:staffId` | `staff/pages/StaffProfilePage.tsx` |
| 9 | Staff documents | tab on 8 | `parts/DocumentsTab.tsx`, `parts/DocumentDrawer.tsx` |
| 10 | Import staff | `/schools/:schoolId/staff/import` | `staff/pages/StaffImportPage.tsx`, `importFile.ts` |
| 11 | On notice, Left, Reinstate | dialogs on 8 | `parts/StatusModals.tsx` |
| 12 | My profile | `/schools/:schoolId/staff/me` (menu: `/school/my-profile`) | `StaffProfilePage.tsx`, `parts/CorrectionModal.tsx` |

Shared pieces added by this flow: the school profile gets a "Staff and departments" card; the menu items Departments, Staff and My profile are real routes (`navigation.ts`); Tabs and breadcrumb links are 44 px high on phones.

## Flow 6: Academic year, classes, subjects (built)
Source: [6-academic-year-classes-subjects/0-requirements.md](6-academic-year-classes-subjects/0-requirements.md) (build decisions and open questions in section 13, API contract in section 14). Code: `src/features/academic`, `src/mock/handlers/academicYears.ts`, `academicClasses.ts`, `academicSubjects.ts`, `src/mock/academicService.ts`, `src/mock/academicSeed.ts`, `src/api/endpoints/academic.ts`, `src/api/dto/academic.ts`, `src/domain/academic.ts`, `src/domain/boardPack.ts`, `src/domain/holidayTemplate.ts`, `src/lib/validationAcademic.ts`.

A school has academic years (Upcoming, Current, Closed; a closed year can be reopened by an Owner or Full access trustee). Each year has terms, working days, a Saturday rule, holidays (with a draft Gujarat template) and events, shown as a calendar. The year holds classes created from the school profile or copied from another year, divisions (capacity, home room, stream), streams and elective groups for Class 11 and 12, and **periods per week by class and subject**, with a division of its own override. Subjects and rooms belong to the school. A year picker in the top bar chooses the year every page shows. The staff form now asks for the subjects a teaching person can teach.

| # | Screen | Route | Page or part file |
|---|---|---|---|
| 1 | Academic years | `/schools/:schoolId/years` (menu: `/school/years`) | `academic/pages/YearsPage.tsx`, `parts/YearBadge.tsx` |
| 2 | Academic year and calendar details | `/schools/:schoolId/years/:yearId` | `pages/YearPage.tsx` |
| 3 | Create or edit year | drawer on 1 and 2 | `parts/YearDrawer.tsx` |
| 4 | Calendar | `/schools/:schoolId/years/:yearId/calendar` | `pages/CalendarPage.tsx` |
| 5 | Add holiday | drawer on 2 and 4 | `parts/HolidayDrawer.tsx` |
| 6 | Add event | drawer on 2 and 4 | `parts/EventDrawer.tsx` |
| 7 | Year switcher | top bar, and a picker on each page | `parts/YearSwitcher.tsx`, `parts/YearPicker.tsx`, `useYearChoice.ts` |
| 8 | Make current, Close, Reopen | dialogs on 2 | `parts/YearStatusModal.tsx` |
| 9 | Classes and divisions | `/schools/:schoolId/classes` (menu: `/school/classes`) | `pages/ClassesPage.tsx`, `parts/ClassDialogs.tsx` |
| 10 | Add or edit division | drawer on 9 | `parts/DivisionDrawer.tsx` |
| 11 | Streams and electives | `/schools/:schoolId/classes/:classId/streams` | `pages/StreamsPage.tsx`, `parts/ElectiveDrawer.tsx` |
| 12 | Subjects and periods | `/schools/:schoolId/subjects` (menu: `/school/subjects`) | `pages/SubjectsPage.tsx` |
| 13 | Add subject | drawer on 12 | `parts/SubjectDrawer.tsx` |
| 14 | Division override | drawer on 12 | `parts/OverrideDrawer.tsx` |
| 15 | Rooms | `/schools/:schoolId/rooms` (menu: `/school/rooms`) | `pages/RoomsPage.tsx` |
| 16 | Add or edit room | drawer on 15 | `parts/RoomDrawer.tsx` |

Shared pieces added by this flow: the school profile gets an "Academic year and classes" card; the Setup menu items point to real routes (`navigation.ts`); the app shell shows the year switcher; the staff Job tab and the Add staff form carry "Subjects they can teach".

## Flow 7: Teacher allocation, bell schedules, timetable (built)
Source: [7-allocation-bell-timetable/0-requirements.md](7-allocation-bell-timetable/0-requirements.md) (build decisions and open questions in section 13, API contract in section 14). Code: `src/features/timetable`, `src/domain/timetable.ts`, `src/mock/timetableService.ts`, `src/mock/handlers/allocation.ts`, `bellSchedules.ts`, `timetable.ts`, `src/mock/timetableSeed.ts`, `src/api/endpoints/timetable.ts`.

For a year of the school, the Principal (or a leader inside their scope) gives every subject of every division a teacher and the divisions a class teacher, defines the bell schedules (with summer and winter dates, zero periods and extra classes), then builds each division's timetable on a days-by-periods grid. The server refuses a teacher in two places at the same clock time (also in another branch of the Trust, shown only as "Busy at"), a double-booked room and a teacher over the daily, weekly or in-a-row limit. A timetable is a draft until it is published from a date; every published version is kept.

| # | Screen | Route | Page or part file |
|---|---|---|---|
| 1 | Teacher allocation | `/schools/:schoolId/allocation` (menu: `/school/allocation`) | `timetable/pages/AllocationPage.tsx` |
| 2 | Pick teacher | list inside 4 | `parts/ChangeSeatDrawer.tsx` |
| 3 | Fill empty seats | modal on 1 | `parts/AllocationDialogs.tsx` (FillModal) |
| 4 | Change teacher | drawer on 1 | `parts/ChangeSeatDrawer.tsx` |
| 5 | Split subject | drawer on 1 | `parts/AllocationDialogs.tsx` (SplitDrawer) |
| 6 | Allocation history | drawer on 1 (also the teacher load drawer) | `parts/AllocationDialogs.tsx` (HistoryDrawer, TeacherLoadDrawer) |
| 7 | Replacements needed | **not built as a drawer**; tags on 1 | see brief section 13 item 5 |
| 8 | Bell schedules | `/schools/:schoolId/bell-schedules` (menu: `/school/bell-schedules`) | `pages/BellSchedulesPage.tsx` |
| 9 | Add or edit bell schedule | drawer on 8 | `parts/BellDrawer.tsx` |
| 10 | Delete bell schedule | modal on 8 | `BellSchedulesPage.tsx` (ConfirmDeleteModal) |
| 11 | Division timetable | `/schools/:schoolId/timetable/divisions/:divisionId` (list: `/schools/:schoolId/timetable`) | `pages/TimetablePage.tsx`, `pages/DivisionTimetablePage.tsx` |
| 12 | Place subject | modal on 11 | `parts/BuilderDialogs.tsx` (PlaceModal) |
| 13 | Auto-fill and Clear | modals on 11 | `parts/BuilderDialogs.tsx` (AutoFillModal), `DivisionTimetablePage.tsx` |
| 14 | Publish | modal on 11 | `parts/BuilderDialogs.tsx` (PublishModal) |
| 15 | Versions | drawer on 11 | `parts/BuilderDialogs.tsx` (VersionsDrawer) |
| 16 | Teacher timetable | tab "By teacher" on the timetable list | `pages/TimetablePage.tsx`, `parts/WeekGrid.tsx` |
| 17 | Room timetable | tab "By room" on the timetable list | `pages/TimetablePage.tsx`, `parts/WeekGrid.tsx` |
| 18 | Timetable rules and weekly limits | tab "Rules" on the timetable list | `parts/RulesPanel.tsx` |

Shared pieces added by this flow: the school profile gets a "Teachers and timetable" card with three links; the menu items Teacher allocation, Bell schedules and Timetable are real routes (`navigation.ts`); the class teacher of a division is now set here and read by the Classes page.

## Flow 8: Setup checklist and readiness (built)
Source: [8-setup-checklist-readiness/0-requirements.md](8-setup-checklist-readiness/0-requirements.md) (build decisions and open questions in section 13, API contract in section 14). Code: `src/features/setup`, `src/domain/setup.ts`, `src/mock/handlers/setup.ts`, `src/mock/setupCopy.ts`, `src/api/endpoints/setup.ts`.

The checklist stores nothing: the ten steps of a school are worked out from the live records of Flows 4 to 7 on every read. A step is Locked until the steps it needs are Done; the first unlocked Pending step is "next". When all ten are Done the school is "Structure ready" (the first time is stored); if a step falls back later the label is "Needs attention". The Locked step screen replaces a step page only when it is locked and has no data.

| # | Screen | Route | Page or part file |
|---|---|---|---|
| 1 | Setup (Trust) | `/trust/setup` | `trust/pages/SetupChecklistPage.tsx`, `setup/parts/SchoolSetupCards.tsx` |
| 2 | Branch setup checklist | `/schools/:schoolId/setup` (menu: `/school/setup`) | `setup/pages/BranchChecklistPage.tsx`, `parts/StepRow.tsx` |
| 3 | Copy setup | modal on 2 | `setup/parts/CopySetupModal.tsx` |
| 4 | Structure check | modal on 2 | `setup/parts/StructureCheckModal.tsx` |
| 5 | Locked step | replaces classes, subjects, allocation, bell schedules and timetable pages | `setup/parts/StepGate.tsx` |
| 6 | Side menu marks | school-level sidebar | `components/layout/AppShell.tsx`, `app/navigation.ts` |

Shared pieces added by this flow: the readiness number on the school profile and the Principal Home card is now live; Mark Live needs the real 10 of 10; the Setup checklist menu item and the school setup items carry marks; the `PageHeader` actions wrap on a phone; the Students menu no longer lists ID cards and Certificates (Flow 10b is out of scope).

## Flow 9: Student records and import (built)
Source: [9-student-records-import/0-requirements.md](9-student-records-import/0-requirements.md) (build decisions and open questions in section 13, API contract in section 14). Code: `src/features/students`, `src/features/placement`, `src/features/studentImport`, `src/domain/students.ts`, `src/domain/placement.ts`, `src/mock/studentService.ts`, `src/mock/placementService.ts`, `src/mock/importService.ts`, `src/mock/handlers/{students,families,corrections,placement,studentImport}.ts`, `src/mock/studentSeed.ts`, `src/api/endpoints/{students,placement,studentImport}.ts`.

For a school, the Administrative Officer (or Principal) maintains student masters and families (up to 4 guardians and pick-up persons), records DPDP consent for sensitive fields (Aadhaar last 4, category, religion, APAAR), manages required documents with verification, raises corrections of name/DOB/gender with proof for Principal/Owner approval, and sets enrolment statuses (Active, Left, Detained). Division allocation, gender balancing, roll number generation rules (alphabetical, boys first, etc.) and lock/unlock are managed for the year, while Class Teachers access their assigned roster in "My class" with masked contact info. The flow also provides Excel/CSV bulk import with a staging area, inline error fixes up to 50 rows, 24-hour rollback, and ZIP photo bulk upload matched by admission number.

| # | Screen | Route | Page or part file |
|---|---|---|---|
| 1 | Students list | `/schools/:schoolId/students` (menu: `/school/students`) | `students/pages/StudentsListPage.tsx` |
| 2 | Add student | `/schools/:schoolId/students/new` | `students/pages/AddStudentPage.tsx` |
| 3 | Student profile (Overview) | `/schools/:schoolId/students/:studentId` | `students/pages/StudentProfilePage.tsx` |
| 4 | Family tab | tab on 3 | `parts/FamilyTab.tsx` (guardian drawer and pick-up dialog inside), `GuardianFields.tsx` |
| 5 | Documents tab | tab on 3 | `parts/DocumentsTab.tsx` |
| 6 | Subjects tab | tab on 3 | `parts/SubjectsTab.tsx` |
| 7 | Enrolment history tab | tab on 3 | `parts/HistoryTab.tsx` |
| 8 | Corrections tab | tab on 3 | `parts/CorrectionsTab.tsx`, `parts/CorrectionModal.tsx` |
| 9 | Approvals: record corrections | `/schools/:schoolId/students/corrections` (menu: `/school/corrections`) | `pages/CorrectionsInboxPage.tsx` |
| 10 | Change status | modal on 3 | `parts/ChangeStatusModal.tsx` |
| 11 | Record consent | modal on 3 | `parts/ConsentModals.tsx` (RecordConsentModal, WithdrawConsentModal) |
| 12 | Families list | `/schools/:schoolId/families` (menu: `/school/families`) | `students/pages/FamiliesPage.tsx` |
| 13 | My class | `/schools/:schoolId/my-class` (menu: `/school/my-class`) | `placement/pages/MyClassPage.tsx` |
| 14 | Import wizard | `/schools/:schoolId/students/import` | `studentImport/pages/ImportWizardPage.tsx` |
| 15 | Import history and rollback | `/schools/:schoolId/students/imports` | `studentImport/pages/ImportHistoryPage.tsx` |
| 16 | Divisions and roll numbers | `/schools/:schoolId/divisions` (menu: `/school/divisions`) | `placement/pages/DivisionsRollPage.tsx` |
| 17 | Photo bulk upload | `/schools/:schoolId/students/photos` | `studentImport/pages/PhotoUploadPage.tsx` |

Shared pieces added by this flow: the school profile gets a "Students" card (`StudentsCard`); menu items Students, Families, Divisions, My class, and Record corrections point to real routes (`navigation.ts`); division student counts and school counts stay live across placement and status changes.

## Flow 10: Enquiry, registration, admission and RTE (built)
Source: [10-enquiry-registration-admission/0-requirements.md](10-enquiry-registration-admission/0-requirements.md) (decisions D1 to D9 and questions Q/QC/QD in section 13, API contract in sections 14C and 14D). Code: `src/features/enquiries`, `src/features/admissions`, `src/domain/admissions.ts`, `src/domain/enquiries.ts`, `src/mock/admissionService.ts`, `src/mock/enquiryService.ts`, `src/mock/applicationService.ts`, `src/mock/handlers/{enquiries,publicEnquiry,admissionSettings,registrationFees,rteImport,applications,applicationsWaitlist,applicationsPublic}.ts`, seeds `admissionSeed.ts`, `enquirySeed.ts`, `applicationSeed.ts`, `src/api/endpoints/{enquiries,admissions}.ts`, `src/lib/qr.ts`.

The front desk (Counsellor, Receptionist, Administrative Officer, Principal) records enquiries on a board by stage, books campus visits (working days, slot limit), follows up (due and overdue, reassign) and shares a link or QR of the school's public enquiry page. A child is registered at the desk or by the parent online (registration fee by a simulated payment, no fee for RTE), papers are verified, the interaction result is recorded where it applies, and the Principal decides (approve with an offer, waitlist, reject; management quota also needs a Trustee Owner or Approver). The parent sees the offer on a link, pays the admission fee, and the school confirms the admission: a student is created in the admitting year (Upcoming by default) with the admission number from Flow 9, a division with free capacity, a family link and the verified papers copied. Offers expire by themselves and free the seat; the waitlist is by position. Seats per class = capacity - continuing - admitted - offers held - unfilled RTE reserved seats. The RTE list is imported from a file within the reserved seats. Parent pages need no sign-in (token links).

| # | Screen | Route | Page or part file |
|---|---|---|---|
| 1 | Enquiries board | `/schools/:schoolId/admissions/enquiries` (menu: `/school/enquiries`) | `enquiries/pages/EnquiriesBoardPage.tsx`, `parts/EnquiryCard.tsx` |
| 2 | Add enquiry | drawer on 1 | `enquiries/parts/AddEnquiryDrawer.tsx` |
| 3 | Enquiry detail | `/schools/:schoolId/admissions/enquiries/:enquiryId` | `enquiries/pages/EnquiryDetailPage.tsx`, `parts/LostModal.tsx` |
| 4 | Book campus visit | modal on 3 | `enquiries/parts/BookVisitModal.tsx` |
| 5 | Share enquiry link and QR | modal on 1 | `enquiries/parts/ShareLinkModal.tsx` |
| 6 | Follow-ups | `/schools/:schoolId/admissions/follow-ups` (menu: `/school/follow-ups`) | `enquiries/pages/FollowUpsPage.tsx`, `parts/ReassignModal.tsx` |
| 7 | Registration form (desk) | `/schools/:schoolId/admissions/register` | `admissions/pages/RegistrationFormPage.tsx`, `parts/RegistrationFields.tsx` |
| 8 | Registration fees | `/schools/:schoolId/admissions/fees` (menu: `/school/registration-fees`) | `enquiries/pages/RegistrationFeesPage.tsx`, `parts/FeeModals.tsx` |
| 9 | Applications | `/schools/:schoolId/admissions/applications` (menu: `/school/applications`) | `admissions/pages/ApplicationsPage.tsx`, `parts/SeatStrip.tsx` |
| 10 | Application detail | `/schools/:schoolId/admissions/applications/:applicationId` | `admissions/pages/ApplicationDetailPage.tsx`, `parts/DocumentsCard.tsx`, `parts/InteractionCard.tsx`, `parts/ActionModals.tsx` |
| 11 | Principal decision | drawer on 10 | `admissions/parts/DecisionDrawer.tsx` |
| 12 | Offer letter | inside 11, Extend offer modal on 10 | `admissions/parts/OfferTerms.tsx`, `offerLetter.ts` |
| 13 | Confirm admission | modal on 10 | `admissions/parts/ConfirmAdmissionModal.tsx` |
| 14 | Waitlist | `/schools/:schoolId/admissions/waitlist` (menu: `/school/waitlist`) | `admissions/pages/WaitlistPage.tsx` |
| 15 | Import RTE list | `/schools/:schoolId/admissions/rte-import` | `enquiries/pages/RteImportPage.tsx`, `parts/rteFile.ts` |
| 16 | Admission settings | `/schools/:schoolId/admissions/settings` (menu: `/school/admission-settings`) | `enquiries/pages/AdmissionSettingsPage.tsx` |
| 17 | Public enquiry form (parent) | `/admission/:schoolCode` | `enquiries/public/PublicEnquiryPage.tsx` |
| 18 | Online registration and payment (parent) | `/admission/register/:token` | `admissions/public/PublicRegistrationPage.tsx` |
| 19 | Document upload (parent) | `/admission/documents/:token` | `admissions/public/PublicDocumentsPage.tsx` |
| 20 | Offer and payment (parent) | `/admission/offer/:token` | `admissions/public/PublicOfferPage.tsx` |

Shared pieces added by this flow: `TextArea` in the UI kit; `PublicShell` frame for the parent pages; the Students list has a Year choice and a "Joins 2027-28" badge for children admitted into the Upcoming year; Bopal gets its classes copied into the Upcoming year 2027-28 in the seed; QR encoder `src/lib/qr.ts` (no library); Admissions menu items are real routes (`navigation.ts`).

## Flow 11: Fee structure, concessions and approvals, parts 11a and 11b (built)
Source: [11-fee-structure-concessions-approvals/0-requirements.md](11-fee-structure-concessions-approvals/0-requirements.md) (decisions in section 10, as-built notes in section 15). Flow 11b (optional services, screens 22 to 24) is **built** (2026-10-18). Code: `src/features/approvals`, `src/features/fees`, `src/domain/{fees,approvals,services}.ts`, `src/mock/{feeService,feeActions,feeAccess,approvalService,feeSeed}.ts`, `src/mock/handlers/{approvals,fees,feeStructures,feeConcessions,feePlan,feeServices}.ts`, `src/api/endpoints/{fees,approvals,services}.ts`, `src/api/dto/{fees,approvals,services}.ts`, `src/lib/validationFees.ts`. `DB_VERSION` is 16.

One approvals engine serves every controlled fee change: a maker raises a request, the matrix of the Trust says whether the Principal or a Trustee (Owner or Approver) decides by amount, a code (OTP) is asked above a limit, the change is applied once on approval, and a maker never approves their own request. A fee structure goes in two steps (Principal review, then Trustee approval). Older approvals (corrections, admission decisions, receipt cancels) stay on their own screens and appear in the inbox as links. Fee heads and receiving accounts are set once per Trust; a structure prices a group of classes for a year (amounts per head and category, instalments, optional FRC check); approved structures bill each student once per year, and the student fee plan shows what is due, conceded, paid and left. Sibling and RTE concessions are automatic rules; Staff ward, Merit and Hardship are granted by hand and go through approval. Opening dues from the old software are imported from a file.

| # | Screen | Route | Page or part file |
|---|---|---|---|
| 1 | Approvals inbox | `/schools/:schoolId/approvals`, `/trust/approvals` (menu: `/school/approvals`) | `approvals/pages/ApprovalsPage.tsx`, `parts/RequestList.tsx` |
| 2 | Request detail | drawer on 1 (`?request=REQ-nnnn`) | `approvals/parts/RequestPanel.tsx` |
| 3 | Decision boxes | modals on 1 and 2 | `approvals/parts/DecisionModals.tsx` |
| 4 | My requests | `/schools/:schoolId/approvals/mine` (menu: `/school/my-requests`) | `approvals/pages/MyRequestsPage.tsx` |
| 5 | Approval rules | `/trust/approval-rules` | `approvals/pages/ApprovalRulesPage.tsx` |
| 6 | Delegation while away | card on 5, drawer on 1 for a Principal | `approvals/parts/DelegationCard.tsx` |
| 7 | Fee heads and receiving accounts | `/schools/:schoolId/fees/heads`, `/trust/fees/heads` (menu: `/school/fee-heads`) | `fees/pages/FeeHeadsPage.tsx` |
| 8 | Add or edit fee head | drawer on 7 | `fees/parts/HeadDrawer.tsx` |
| 9 | Add or edit receiving account | drawer on 7 | `fees/parts/AccountDrawer.tsx` |
| 10 | Fee structures | `/schools/:schoolId/fees/structures` (menu: `/school/fee-structures`); Trust: `/trust/fees` | `fees/pages/FeeStructuresPage.tsx`, `TrustFeesPage.tsx`, `parts/StructureBits.tsx` |
| 11 | Structure builder | `/schools/:schoolId/fees/structures/new`, `/:structureId/edit` | `fees/pages/StructureBuilderPage.tsx`, `parts/structureForm.tsx` |
| 12 | Structure detail and approval view | `/schools/:schoolId/fees/structures/:structureId` | `fees/pages/StructureDetailPage.tsx` |
| 13 | Copy last year | modal on 10 | `fees/parts/CopyYearModal.tsx` |
| 14 | Revision | `/schools/:schoolId/fees/structures/:structureId/revision` | `fees/pages/RevisionPage.tsx` |
| 15 | Opening dues import | `/schools/:schoolId/fees/opening-dues` (menu: `/school/opening-dues`) | `fees/pages/OpeningDuesPage.tsx`, `openingFile.ts` |
| 16 | Concessions | `/schools/:schoolId/fees/concessions` (menu: `/school/concessions`) | `fees/pages/ConcessionsPage.tsx` |
| 17 | Grant a concession | drawer on 16 and on 19 | `fees/parts/GrantDrawer.tsx` |
| 18 | End a concession | modal on 16 | `fees/parts/EndConcessionModal.tsx` |
| 19 | Student fee plan | tab "Fees" on `/schools/:schoolId/students/:studentId` | `fees/parts/FeesTab.tsx` |
| 20 | Student fee category | drawer on 19 | `fees/parts/FeeCategoryDrawer.tsx` |
| 21 | Home tiles | on `/home` (school roles and Trust) | `fees/parts/FeeHomeCards.tsx` |
| 22 | Services (Services and Enrolments tabs) | `/schools/:schoolId/fees/services` (menu: `/school/services`) | `fees/pages/ServicesPage.tsx` |
| 23 | Add or edit service | drawer on 22 | `fees/parts/ServiceDrawer.tsx` |
| 24 | Enrol, Change option, Stop service | modals on 22, and on the Services card of 19 | `fees/parts/EnrolModal.tsx`, `ChangeOptionModal.tsx`, `StopServiceModal.tsx` |

Part 11b: a service is something a family can choose (transport, lunch, hostel, a kit). The Accountant defines it once (department, fee head of type Optional service, options with fees, a "Makes the child a boarder" switch); only the Principal switches it on or off; the Accountant, the Administrative Officer and the head of the service's department enrol, change option and stop. A child is billed whole months, following the instalments of their structure (a one-time service bills once). A boarding service moves the child to the Boarder amounts of the structure while Active and back when stopped. Stopping removes unpaid dues after the last month billed and turns money already paid above the new figure into credit. The child's Fees tab has a Services card. Not built: a Trustee request to change a fee for a new year, parent requests, a notice period.

Shared pieces added by this flow: the menu shows how many requests wait for the person on "Approvals" (`isApprovals` in `navigation.ts`, read from `/approvals/summary`); the Trust menu has its own Fees group (`TRUST_FEES`); the Accountant and Cashier can open a child's profile read only (masked numbers) to read the Fees tab; the tab strip scrolls the selected tab into view on a phone; the Flow 10 decision drawer takes the offer amount from the structure's Admission fee and shows it disabled with the reason (Q5).

## Flows 2 to 10b: what each covers
- **2 Organization onboarding** (built, see above). A new Trust owner signs up with a mobile, completes a 3-step wizard (Trust basics, Owner details, Review; no price at sign-up), and lands on a welcome screen. Resume of a saved draft, blocked-until-payment state, error states. Platform-created organizations are a console feature (`_platform-console-later`).
- **3 Owner first run** (built, see above). Setup checklist entry, Trust profile (view/edit), Trust documents by type with upload and verification status, data processing agreement, governance members (invite, edit access level, make owner, remove) and a different Home per access level.
- **4 School setup** (built, see above). Schools list, new school in 5 steps (basics, profile, identifiers such as UDISE, plan, review and pay), school profile and settings, leadership (assign or replace Principal, add leaders), mark Live, archive and restore, and billing per school (slab plans, add-ons, coupons, invoices, renewal, refund within 14 days; model in `docs/reference/billing-model.md`).
- **5 Departments and staff** (built, see above). Standard 14 departments and a 67-designation catalogue, reporting lines and department heads, staff list with filters, add/edit staff, staff profile and documents, import, status actions (Active, On notice, Left), "My profile" for staff.
- **6 Academic year, classes, subjects** (built, see above). Academic years, terms and calendar (holidays, events), year switcher and confirmations, classes and divisions, Classes 11-12 streams and electives, subjects with periods per week, rooms.
- **7 Allocation, bell schedule, timetable** (built, see above). Teacher allocation per division and subject (theory/practical split, workload limits), bell schedules by season, timetable builder (place, autofill, clear, publish, versions), teacher timetable.
- **8 Setup checklist and readiness.** Trust checklist (6 rows) and school checklist (10 steps) read live from earlier flows; "Structure ready" gate; structure check.
- **9 Student records and import.** Student list and record (fields in `student-data-fields.md`), families and guardians (up to 4 plus pick-up persons), documents and consent, status changes, Excel import through a holding area with inline fixes, photo import, divisions and roll numbers, correction approvals.
- **10 Enquiry to admission, RTE.** Enquiry board, add and follow up, school visits and interaction, share link and QR, online registration with documents and fee, applications, Principal decision (approve, waitlist, reject, age relaxation, management quota), offer letter and payment, confirm admission (student, family and enrolment created together), waitlist, RTE import and rounds, settings, public enquiry.
- **10b ID cards and certificates** (**out of scope for now**, user 2026-10-18; do not build or plan). ID card designer and print sheets, vendor export; certificates (bonafide, character, study, date of birth) with serial numbers, signing by the Principal, cancel, and public QR verification.

## Flow 12: Fee collection, receipts, dues and online payment (12a and 12b built 2026-10-18; 12c built 2026-10-19)
Source: [12-fee-collection-receipts-dues/0-requirements.md](12-fee-collection-receipts-dues/0-requirements.md). Split by the user (2026-10-18): **12a** counter and receipts (screens 1 to 10), **12b** dues (defaulters, late fine, reminders), **12c** parent web pages and online payment (simulated gateway). Defaults for Q3 and Q6 to Q10 accepted. **12a is built** (screens 1 to 10 plus the public receipt check page the receipt QR opens). **12b is built** (screens 11 to 15: defaulters, demand notice, late fine and reminder settings, waive a fine, reminders log). **12c is built** (screens 16 to 19: parent Fees, Pay with a test gateway, parent Receipts, staff Online payments).

| # | Screen | Route | Screen doc |
|---|---|---|---|
| 1 | Fee dashboard | `/schools/:schoolId/fees/collection` | 1-fee-dashboard.md |
| 2 | Collect fees | `/schools/:schoolId/fees/collect` | 2-collect-fees.md |
| 3 | Receipt view and print | `/schools/:schoolId/fees/receipts/:receiptId` | 3-receipt-view.md |
| 4 | Receipts | `/schools/:schoolId/fees/receipts` | 4-receipts.md |
| 5 | Cheques | `/schools/:schoolId/fees/cheques` | 5-cheques.md |
| 6 | Day close | `/schools/:schoolId/fees/day-close` | 6-day-close.md |
| 7 | Cancel receipt request | modal on 3 and 4 | 7-cancel-receipt-request.md |
| 8 | Refund request | drawer on 3 and 10 | 8-refund-request.md |
| 9 | Ad-hoc charge | drawer on the Fees tab and 10 | 9-adhoc-charge.md |
| 10 | Student ledger | section of the student Fees tab | 10-student-ledger.md |
| 3b | Public receipt check (QR target, no sign in) | `/receipt-check?no=<receipt no>` | 3-receipt-view.md |

12b screens (built; docs `11-defaulters.md` to `15-reminders-log.md`):

| # | Screen | Route | Screen doc |
|---|---|---|---|
| 11 | Defaulters | `/schools/:schoolId/fees/defaulters` | 11-defaulters.md |
| 12 | Demand notice (print, A4) | `/schools/:schoolId/fees/defaulters/notice?ids=...&payBy=...` | 12-demand-notice.md |
| 13 | Late fine and reminders (settings) | `/schools/:schoolId/fees/fine-reminders` | 13-late-fine-and-reminders.md |
| 14 | Waive a late fine | modal on the student Fees tab, Late fines card | 14-waive-fine.md |
| 15 | Reminders log | `/schools/:schoolId/fees/reminders` | 15-reminders-log.md |

12c screens (built; docs `16-parent-fees.md` to `19-online-payments.md`):

| # | Screen | Route | Screen doc |
|---|---|---|---|
| 16 | Parent fees (per child) | `/parent/fees` (Parent menu: Fees) | 16-parent-fees.md |
| 17 | Pay: order page and the test gateway | `/parent/pay/:orderId`, public `/gateway/:token` | 17-pay.md |
| 18 | Parent receipts (list and one receipt) | `/parent/receipts`, `/parent/receipts/:receiptId` | 18-parent-receipts.md |
| 19 | Online payments (orders, settlements, webhook log, settings) | `/schools/:schoolId/fees/online-payments` (`/school/online-payments`) | 19-online-payments.md |

`/school/defaulters`, `/school/reminders` and `/school/fine-reminders` redirect to the active school. The Trust Fee dashboard (`/trust/fees/collection`) has one card per school with links to its dashboard, receipts, cheques, defaulters and day close.

Built routes: `/school/collection`, `/school/collect`, `/school/receipts`, `/school/cheques` and `/school/day-close` redirect to the active school. Print: `?print=1` on a receipt opens the print dialog, `?print=all` prints every receipt of the same payment. The Fees menu has Collection, Receipts, Cheques and Day close (Defaulters is still planned, 12b); the Accountant also gets Collect fees first, the Cashier a Counter group.

Each brief lists its own API contract needs, open questions and decisions; start there.

## Flow 13: Attendance, leave and proxy (13a staff leave, 13b student marking, 13c student leave and 13d staff attendance built 2026-10-19; 13e proxy built 2026-10-20)
Source: [13-attendance-leave-proxy/0-requirements.md](13-attendance-leave-proxy/0-requirements.md) (merged index, build order 13a to 13f, as-built notes in section 9). Code: `src/features/leave`, `src/domain/leave.ts`, `src/mock/{leaveService,leaveSeed}.ts`, `src/mock/handlers/leave.ts`, `src/api/endpoints/leave.ts`, `src/api/dto/leave.ts`, `src/lib/validationLeave.ts`, and the approvals engine additions (`src/domain/approvals.ts`, `src/mock/approvalService.ts`, `src/features/approvals/parts/LeaveRulesCard.tsx`). `DB_VERSION` is 22 (13b code: `src/features/attendance`, `src/domain/attendance.ts`, `src/mock/{attendanceService,attendanceSeed}.ts`, `src/mock/handlers/attendance.ts`, `src/api/endpoints/attendance.ts`, `src/api/dto/attendance.ts`, `src/lib/validationAttendance.ts`).

13a screens (built; docs `1-my-leave.md` to `9-adjust-balance.md`):

| # | Screen | Route | Screen doc |
|---|---|---|---|
| 1 | My leave (tiles, list, coming up) | `/schools/:schoolId/leave` (menu: `/school/leave`) | 1-my-leave.md |
| 2 | Apply for leave (drawer, also on behalf) | drawer on 1, `?apply=1` | 2-apply-leave.md |
| 3 | Leave detail (chain, ledger, cancel, shorten, recall, decide) | drawer, `?open=<leave id>` | 3-leave-detail.md |
| 4 | Leave in the Approvals inbox and the leave rule | Leave category on `/schools/:schoolId/approvals`; card on `/trust/approval-rules` | 4-leave-in-approvals.md |
| 5 | Leave calendar | `/schools/:schoolId/leave/calendar` (`/school/leave-calendar`) | 5-leave-calendar.md |
| 6 | Leave policy | `/schools/:schoolId/leave/policy` (`/school/leave-policy`) | 6-leave-policy.md |
| 7 | Leave type | drawer on 6 | 7-leave-type.md |
| 8 | Leave balances and Requests (Adjust, Import) | `/schools/:schoolId/leave/balances` (`/school/leave-balances`) | 8-leave-balances.md |
| 9 | Adjust balance | drawer on 8 | 9-adjust-balance.md |

Menus: Leave for every school role with a staff record; Leave policy and Leave balances for the HR Executive, Principal, Vice Principal and Administrative Officer; Approvals added for the Coordinator, Section Head, Administrative Officer and HR Executive. Home has a My leave card. The `/school/...` redirects keep the query string.

13b screens (built; docs `b1-mark-attendance.md` to `b8-home-cards.md`; as-built notes in section 10 of the brief):

| # | Screen | Route | Screen doc |
|---|---|---|---|
| b1 | Attendance (division cards of a marker) | `/schools/:schoolId/attendance/mark` (menu: `/school/attendance`, a teacher lands here) | b1-mark-attendance.md |
| b2 | Register of a day (mark, edit, history, print daily sheet) | `/schools/:schoolId/attendance/mark/:divisionId?date=` | b2-register-of-a-day.md |
| b3 | Request a correction | drawer on b2 | b3-request-correction.md |
| b4 | Daily attendance (tiles, divisions, last six days) | `/schools/:schoolId/attendance` (menu: `/school/attendance` for non-teachers) | b4-daily-attendance.md |
| b5 | Attendance rules and Freeze | `/schools/:schoolId/attendance/rules` | b5-attendance-rules.md |
| b6 | Monthly register (print, CSV) | `/schools/:schoolId/attendance/register` | b6-monthly-register.md |
| b7 | Student Attendance tab | `?tab=attendance` on the student profile | b7-student-attendance-tab.md |
| b8 | Home cards (Attendance to mark, Attendance today) | Home | b8-home-cards.md |

Menus: Student attendance under Daily for school roles (a Teacher has Attendance); the Approvals inbox has an Attendance chip and the request panel shows the lines and an Open register link. Trustees have a planned Daily item with no link yet.

13c screens (built; docs `c1-leave-requests.md` to `c9-changes-to-13b-screens.md`; as-built notes in section 11 of the brief):

| # | Screen | Route | Screen doc |
|---|---|---|---|
| c1 | Leave requests (student leave: Pending, Decided, Past; Decide) | `/schools/:schoolId/attendance/leave` (menu: `/school/attendance/leave`) | c1-leave-requests.md |
| c2 | Decide a leave | dialog on c1 and on the register cards | c2-decide-leave.md |
| c3 | Record a leave (phone, letter, in person) | drawer on c1 | c3-record-leave.md |
| c4 | Follow-ups (long absence, call log, close) | `/schools/:schoolId/attendance/follow-ups` (menu: `/school/attendance/follow-ups`) | c4-follow-ups.md |
| c5 | Absent alerts (queue, outbox, Send now) | `/schools/:schoolId/attendance/alerts` (menu: `/school/attendance/alerts`) | c5-absent-alerts.md |
| c6 | Low attendance (Watch and Below, CSV, messages sent) | `/schools/:schoolId/attendance/low` (menu: `/school/attendance/low`) | c6-low-attendance.md |
| c7 | Parent Attendance (today, month, calendar) | `/parent/attendance` (Parent workspace) | c7-parent-attendance.md |
| c8 | Parent Leave (list, apply, cancel) | `/parent/leave` (Parent workspace) | c8-parent-leave.md |
| c9 | Changes to the 13b screens (Register, History, student tab, Home cards, Rules) | the 13b routes | c9-changes-to-13b-screens.md |

Menus: Leave requests, Follow-ups, Absent alerts and Low attendance under Daily for school roles (a Teacher has Leave requests with a count); the parent menu has Attendance and Leave.

13d screens (built; docs `d1-my-attendance.md` to `d9-attendance-months.md`; as-built notes in section 12 of the brief):

| # | Screen | Route | Screen doc |
|---|---|---|---|
| d1 | My attendance (punch card, month calendar, totals) | `/schools/:schoolId/staff-attendance/me` (menu: `/school/my-attendance`) | d1-my-attendance.md |
| d2 | Missed punch (drawer on d1) | drawer | d2-missed-punch.md |
| d3 | Staff attendance on Home (punch card, "Staff today") | Home | d3-staff-attendance-home-card.md |
| d4 | Staff attendance: Today (tiles, table, filters) | `/schools/:schoolId/staff-attendance` (menu: `/school/staff-attendance`) | d4-staff-today.md |
| d5 | Add punch, Mark absent and Undo, Punches for review | drawers and dialogs on d4 | d5-staff-attendance-actions.md |
| d6 | Waive late marks | dialog on d4 | d6-waive-late-marks.md |
| d7 | Shifts and settings | `/schools/:schoolId/staff-attendance/shifts` | d7-shifts-and-settings.md |
| d8 | Devices, mapping, unmapped punches and CSV import | `/schools/:schoolId/staff-attendance/devices` | d8-devices-and-import.md |
| d9 | Attendance months (close, reopen, keep open, export) | `/schools/:schoolId/staff-attendance/months` | d9-attendance-months.md |

Menus: My attendance for every staff role (next to Leave); Staff attendance under Daily for Principal, Vice Principal and Administrative Officer, and under People for the HR Executive. The Approvals inbox shows Missed punch, Late waiver and Reopen requests under the Attendance chip.

13e screens (built; docs `e1-substitution-board.md` to `e9-proxy-log.md`; as-built notes in section 13 of the brief):

| # | Screen | Route | Screen doc |
|---|---|---|---|
| e1 | Substitution board (away teachers, periods, Auto-assign, Release) | `/schools/:schoolId/substitutions` (menu: `/school/substitutions`) | e1-substitution-board.md |
| e2 | Assign a substitute (candidates, override, replace) | drawer on e1 | e2-assign-drawer.md |
| e3 | Choose another way (merge, library, PE, supervised study) | dialog on e1 | e3-fallback-modal.md |
| e4 | My proxies (teacher, "I cannot take this", take the register) | `/schools/:schoolId/substitutions/mine` (menu: `/school/my-proxies`) | e4-my-proxies.md |
| e5 | Proxy tiles and "Your proxies today" on Home | Home | e5-substitution-home-card.md |
| e6 | On duty entries | drawer on e1 | e6-on-duty-drawer.md |
| e7 | Proxy rules and exempt staff | `/schools/:schoolId/substitutions/rules` | e7-proxy-rules.md |
| e8 | Substitution sheet (print, share) | `/schools/:schoolId/substitutions/sheet` | e8-substitution-sheet.md |
| e9 | Proxy log, counts and allowance | `/schools/:schoolId/substitutions/log` (HR menu: `/school/substitutions/log`) | e9-proxy-log.md |

Menus: Substitutions under Daily for Principal, Vice Principal, Administrative Officer, Coordinator and Section Head (planned for Trustees, who have no school workspace); My proxies for teachers; Proxy log for the HR Executive.

13f screens (built; docs `f1-period-mode-switch.md` to `f5-opening-attendance.md`; as-built notes in section 14 of the brief):

| # | Screen | Route | Screen doc |
|---|---|---|---|
| f1 | Attendance mode (daily or period-wise per class group) | section of `/schools/:schoolId/attendance/rules` | f1-period-mode-switch.md |
| f2 | My periods (teacher) and Period attendance (office) | `/schools/:schoolId/attendance/periods` (menu: `/school/my-periods`) | f2-my-periods.md |
| f3 | Period register | `/schools/:schoolId/attendance/periods/:divisionId/:slot` | f3-period-register.md |
| f4 | Subject-wise attendance and the By subject section of the student tab | `/schools/:schoolId/attendance/subjects` (menu: `/school/attendance/subjects`) | f4-subject-wise-attendance.md |
| f5 | Opening attendance import | `/schools/:schoolId/attendance/opening` (menu: `/school/attendance/opening`) | f5-opening-attendance.md |

Menus: My periods and Subject-wise attendance for teachers; Period attendance and Subject-wise attendance under Daily for the leaders; Opening attendance under Daily for the Principal and the Administrative Officer only.
