# Flow 8: Setup checklist and readiness: requirements brief

Role: Trustee (Owner, Full access) and Principal. Trustee Approver and View only see progress read-only. Vice Principal and Administrative Officer see their own branch's checklist and open the steps they have rights to.
SRS: Phase 11 (Setup wizard and readiness checklist), applied with the user answers of 2026-10-10 (section 10).
Surface: client web staff app (1440 x 900). Trust-level Setup screen for Trustees, Branch setup checklist for a school. Not an onboarding wizard: it is a status board that opens the screens of earlier flows.
Status: **built 2026-10-18** (screens 1 to 6; build decisions and open questions in section 13, API contract in section 14). Brief written 2026-10-10; four conflicts were put to the user and answered the same day (section 10). Non-blocking points are in section 11.

## 1. Purpose and roles
The checklist tells the Trust and each school what is finished and what to do next. It stores no work of its own: every step's status is read from the live records of earlier flows every time the screen opens (SRS FR-11-02, BR-11-04). Steps unlock only when the steps they depend on are Done. It ends in "Structure ready", the end of Release 1: staff, academic year, classes, subjects, allocation, bell schedules and published timetables exist.

| Role | Can do (source) |
|---|---|
| Trustee Owner / Full access | See all checklists, create schools, copy setup, run the structure check, open any step (SRS perm table) |
| Trustee Approver, View only | See all progress; no buttons that change data; banner "You have view-only access." (SRS US-11-04, Flow 3) |
| Principal | Own school's checklist, run the structure check, open steps; cannot copy setup from another school (SRS) |
| Vice Principal | Own school's checklist; open steps they have rights to (academic steps) (SRS) |
| Administrative Officer | Own school's checklist; open Departments and Add staff steps (SRS) |
| Platform admin | With support access: same as Trustee Full, each action logged "Platform support"; without it: only counts per Trust (console side, not drawn here) (SRS US-11-07) |
| System | Works out statuses, records first-done time and user, sends notifications (SRS) |

## 2. Upstream (what must exist; nothing is asked twice)
Every step reads data collected in an earlier flow. This flow collects no new school data.
| Step | Reads from | Flow |
|---|---|---|
| Trust profile | PAN, registration, address and settings filled | 3 |
| Trust documents | documents uploaded per type, "x of N" | 3 |
| Data processing agreement | accepted by Owner | 3 (decision Flow 2) |
| Governance members | members invited, accepted, pending | 3 |
| Branches | at least one school exists, not archived | 4 |
| First school Live | first school status Live | 4 (Mark Live) |
| Branch profile | UDISE code present, board and class range set | 4 |
| Assign Principal | Principal assigned (staff record, designation Principal) | 4, 5 |
| Departments and heads | Academic department has a head; departments in use | 5 |
| Add staff | at least one Active teacher with subjects | 5 |
| Academic year and calendar | a Current academic year, working days, Saturday rule | 6 |
| Classes and divisions | at least one division; classes inside the school's class range | 6 |
| Subjects and periods per week | every class from Class 1 up has class subjects | 6 |
| Teacher allocation | every subject of every division has a teacher; class teacher where required | 7 |
| Bell schedules | every class group has a weekday bell schedule | 7 |
| Timetables | every division from Class 1 up has a published timetable with no unpublished changes | 7 |

## 3. Data collected
No new school fields. This flow creates only history and log rows:
| Item | Fields | Why | Used by |
|---|---|---|---|
| Onboarding progress | trust, school (empty for Trust-level steps), step key, status, first done at, first done by, last checked at | history and time measure; status itself is live | support console, reminders |
| Structure ready record | school, ready at, ready by, hours since sign-up, hours since first school created, state (Structure ready / Needs attention) | "ready in under one working day" goal; both measures stored (section 11) | console counts, notifications |
| Setup copy log | id, source school, target school, items copied, items skipped with reason, copied by, copied at | audit | activity log, Principal notice |

## 4. Statuses and rules (SRS BR-11-01 to BR-11-08, with answers)
**Trust-level card, 6 rows (user answer 2026-10-10):** Trust profile, Governance members, Branches, Trust documents, Data processing agreement, First school Live. Fixed order in this card is the SRS order with the agreement added; rows are Done or Pending (a row can be Locked only by the dependency below).
**School card, 10 steps in this fixed order:** Branch profile, Assign Principal, Departments and heads, Add staff, Academic year and calendar, Classes and divisions, Subjects and periods per week, Teacher allocation, Bell schedules, Timetables.

Dependencies (SRS BR-11-02 plus user answer 4):
| Step | Needs |
|---|---|
| Branch profile, Assign Principal, Departments and heads, Academic year and calendar | nothing |
| Add staff | Departments and heads |
| Classes and divisions | Academic year and calendar |
| Subjects and periods per week | Classes and divisions |
| Teacher allocation | Add staff and Subjects and periods per week |
| Bell schedules | Academic year and calendar **and Classes and divisions** (user answer, differs from SRS) |
| Timetables | Teacher allocation and Bell schedules |
| First school Live (Trust card) | Branches; Mark Live of Flow 4 needs UDISE, Principal and readiness |

"Done" definitions (SRS BR-11-03): Branch profile has an 11-digit UDISE code; a Principal is assigned; the Academic department has a head; at least one Active teacher with subjects exists; a Current academic year exists; at least one division exists; every class from Class 1 up has subjects; every subject of every division has a teacher; every class group has a weekday bell schedule; every division from Class 1 up has a published timetable with no unpublished changes. Pre-primary needs no period timetable (Flow 7 rule, answers SRS open question).

Row marks: Done (tick), Pending (Open button; the first unlocked Pending row says Continue), Locked (lock, no button, reason line), Attention "!" with Fix (a non-blocking gap such as no UDISE code on the profile; it does not lock later steps, SRS US-11-01). Note: with the UDISE rule in BR-11-03, a missing UDISE keeps the school from "Structure ready" even though later steps stay unlocked.
- A user can never tick a step by hand (BR-11-04). A locked step stops new work started from the checklist; it never deletes or hides data (BR-11-05).
- A Done step can go back to Pending (teacher leaves); later steps show Locked for new work, data kept (SRS US-11-02).
- Percentage = Done steps / 10, rounded (SRS valid list). Archived schools are not shown or counted (BR-11-08).
- "Structure ready" = all 10 steps Done; label "Needs attention" if a ready school has a step no longer Done (FR-11-10). **Only the 10 steps block; warnings never block (user answer 2).**
- Needs attention is a label and a notice only; no later work is paused (user answer 3).
- Warnings listed by the structure check (non-blocking): department without a head, staff invites not accepted, division without a class teacher, affiliation number missing (SRS US-11-06).
- Release 2 and 3 steps (students, fees, admissions) are added later as new steps with their own dependencies; until then the note "Fees, students and admissions are added in Releases 2 and 3." shows (FR-11-12).

## 5. Copy setup from an existing school (SRS US-11-05)
- Only a Trustee with Owner or Full access; source and target are two different schools of the same Trust; at least one item ticked.
- Items with counts: departments and designations, academic year dates and holidays, classes and divisions, subjects and periods per week, bell schedules, timetable rules. Never copied: staff, heads, Principal, teacher allocation, timetables (BR-11-06).
- Target item that already has data is skipped: "Not copied: already has data". Classes outside the target's class range are skipped and listed.
- Result summary lists copied and skipped with reasons; the checklist is worked out again; the activity log records source, target and items; Principal of the new school is notified.
- Seasons: bell schedules with Valid from and until dates copy as they are; the Principal reviews dates (section 11).

## 6. Downstream (who uses this flow's output)
| Consumer | Uses | SRS phase |
|---|---|---|
| Flow 4 Mark Live | readiness checklist complete (with UDISE and Principal) before Live | 3, 11 |
| Student import and admissions | Structure ready of a school before students are loaded (new steps in Release 2) | 12 to 16 |
| Fees setup | same | 17 to 22 |
| Platform console | counts of Structure ready schools and days since sign-up | 11, console |
| Notifications | Structure ready, Needs attention, copied setup, no progress reminder | 11, 1 |
| Side menu | marks "next" on the next step and "locked" on locked steps for the school-level menu | 11 |
| Reports | time from sign-up to Structure ready | 61 to 64 |

## 7. Notifications (SRS notification table)
| Event | To | Channel | Text |
|---|---|---|---|
| School reaches Structure ready for the first time | Owner Trustees, Principal | App | "<School> is structure ready. All timetables are published." |
| A ready school needs attention | Principal | App | "<School> setup needs attention: <step> is no longer complete." |
| Setup copied from another school | Principal of the new school | App | "Setup was copied from <source school>. Please review departments, classes and subjects." |
| No setup progress for N days (default 3) | Owner Trustee | App, WhatsApp | "Setup of <School> is at <N> of 10 steps. Next step: <step>." |

## 8. Legal and compliance (India)
- UDISE code is the school's government identity; its absence is shown as "!" and blocks "Structure ready" and Mark Live (Flow 4 Q2, SRS BR-11-03).
- The checklist reads the agreement (DPDP Act consent record) only as Done or Pending; the agreement itself is Flow 3.
- Affiliation number missing is a warning, not a block (SRS). Boards (CBSE, GSEB, ICSE) come from the school profile.
- Activity log keeps every copy and structure-check result; entries cannot be edited (BR-01-04).

## 9. Edge cases
Trust with no school (empty state, Create school button for Owner and Full). One school only. Two schools, one Live and one Setting up. School archived (hidden, not counted). Principal not yet assigned (Owner acts). Steps done out of order (only real dependencies lock). Teacher leaves after Structure ready (step back to Pending, label Needs attention). Class added after Structure ready (division without timetable -> Needs attention). Target school already has classes (skipped). Source class range wider than target. Viewer opens the screen. Platform support acting. Several Principals/Vice Principals open the same checklist. Percentage rounding (3 of 10 = 30%). Very long school names. Locked step opened from menu or link. Trial blocked for non-payment (buttons disabled as in Flow 3).

## 10. Decisions
User answers 2026-10-10:
1. Trust-level card has 6 rows: SRS 4 + Data processing agreement + First school Live.
2. Only the 10 steps block "Structure ready"; warnings never block.
3. Needs attention is a label and notification only.
4. Bell schedules need Academic year and Classes and divisions (not Academic year only).
SRS applied as written (user may change): assisted onboarding uses the same screens with support access and "Platform support" in the log; copy list as in section 5; reminder after 3 days without progress (platform value, no client screen); pre-primary needs no timetable for Structure ready; time-to-ready stored from sign-up and from first school created.

## 11. Open, non-blocking
1. Time-to-ready: stored from both sign-up and first school created; which one the console shows is a reporting choice for later.
2. Reminder days: default 3; where a Trust can change it is not in the SRS (platform value for now).
3. Copy of bell schedules that carry season dates: dates inside the new year are kept, dates outside are reset and the result says how many to review (section 13 item 11).
4. Done 2026-10-18: the side-menu marks (count, next, lock) are built in `AppShell` and `navigation.ts`.

## 12. Screens to draw (screen docs 1 to 6)
1 Setup (Trust): Trust-level card (6 rows), four counts, school cards. States: Default (new Trust, no school), In progress, All ready, View only. 2 Branch setup checklist: 10 steps. States: Default, Principal view, Needs attention, Structure ready. 3 Copy setup from an existing school (modal: choose source, tick items with counts, result summary). 4 Structure check result (modal: blocking items with links, warnings). 5 Locked step screen (explains what to finish first, with links). 6 Side menu marks (next, locked) as sidebar states shown on 2 and 5.

## 13. Build decisions and open questions (built 2026-10-18)
Everything below was checked against the code (`src/domain/setup.ts`, `src/mock/handlers/setup.ts`, `src/mock/setupCopy.ts`). Items marked QUESTION are defaults the user or the design partner may change.

1. **Nothing is stored for a step.** `setupOf(c, school)` works out all ten statuses on every read from the live records of Flows 4 to 7. The only stored rows are `structureReady` (first time a school had all ten Done: time, who read it, hours since the Trust signed up, hours since its first school was created) and `setupCopies` (the copy log). The brief's "Onboarding progress" history table is not built: it would store nothing the live read does not already show. DB version 11.
2. **The ready record is written on the first read that finds 10 of 10** (any role that can read the checklist, including the sidebar). In a real backend this belongs to a job or to the write that completed the last step. QUESTION (build): none for the user; noted for the real backend.
3. **Done rules, as coded:** Branch profile = valid UDISE and at least one class range; Principal = a Principal in effect today; Departments = the Academic department has a head; Add staff = at least one Active teacher with subjects marked; Academic year = a Current year; Classes = at least one division in the Current year; Subjects = every class from Class 1 up has at least one subject with periods; Teacher allocation = seats exist and none is empty (class teachers are a warning, not a step); Bell schedules = every class group that has divisions from Class 1 up has a schedule for every Monday to Friday; Timetables = every division from Class 1 up is Published with no changes waiting. Pre-primary needs no timetable and no seats.
4. **State label:** `ready` = ten Done; `attention` = not ten Done but a ready record exists; `setting_up` otherwise. The label "Needs attention" names the first step that is not Done. Nothing pauses (user answer 3).
5. **"Next" is the first Pending step that is not Locked.** A UDISE gap is Pending with "!" and Fix, and does not lock later steps. Buttons: Done = View, Pending = Open, next = Continue, "!" = Fix. A Locked row shows "Open" in a quiet style: it opens the Locked step screen, so nobody is stuck.
6. **Locked step screen (screen 5) is a gate on five routes**: classes (and streams), subjects, allocation, bell schedules, timetable (and its division builder). It replaces the page **only when the step is Locked and has no data** (`hasData`); a locked step that already has data opens as before (BR-11-05: data is never hidden). Flow 7 keeps its own finer lock per division on top. If the checklist cannot be read the page opens normally. Profile, leadership, departments, staff, years and rooms are never gated.
7. **Mark Live (Flow 4) now needs the real checklist**: the school's computed 10 of 10, or the mock-only flag `demoReady` on the school record (no seed sets it; the tests use it to Mark Live a school without a full timetable). The demo schools that are already Live (Satellite and others) keep their stored Live status, so a Live school can show less than 10 of 10 on the Trust page. QUESTION for the user / design partner (partner list #10): should a school be allowed to go Live before Structure ready?
8. **Readiness number on the school profile and the Principal Home card is now the live count** (`provideReadiness` in `handlers/schools.ts`, filled by `handlers/setup.ts`; this avoids an import cycle between schools, setup and timetable).
9. **Who can do what (as coded):** the checklist can be read by anyone who can open the school (Trustee, Principal and school roles that reach the page); "Check structure" by a Trustee with Owner or Full access, or the Principal of that school; "Copy setup" only by a Trustee with Owner or Full access (the brief said Owner and Full; Approver and View only cannot). View only trustees see everything with the banner "You have view-only access." and no buttons. A blocked or suspended school shows the reason from Flow 4 and the same read-only state.
10. **Trust page keeps the six Flow 3 rows** and adds the four counts (schools and how many Live, active staff, divisions in Current years, governance members and invites pending), one card per school that is not archived (progress, state label, Continue and Open checklist) and the footer note. A Live school with a low count is possible in the demo (item 7).
11. **Copy setup, as coded:** source = another school of the Trust that is not archived. Items: departments the school added (not the standard ones), year dates, terms and holidays, classes and divisions (only classes inside the target's class range; others are skipped with the reason), subjects with periods per week (only subjects the target already has; others skipped by name), bell schedules (season dates that fall inside the new year are kept; dates outside it are reset to the year's start and the result says how many to review), timetable rules. An item the target already has is skipped ("Not copied: already has data"). An item the source has none of is disabled with the reason. Staff, heads, Principal, allocation and timetables are never copied. Subjects need classes first ("no classes yet" skip).
12. **Notifications are not built** (nothing is sent): Structure ready, Needs attention, "setup copied" to the new Principal, the three-day reminder. The activity log gets `setup_checked`, `setup_copied` and `structure_ready`. Same position as Flows 4 to 7.
13. **Sidebar marks (screen 6):** on the school-level menu the item Setup checklist shows "N of 10", the next step shows "next", locked steps show a lock; Done steps carry nothing. Hover text: "Next step" or "Locked: finish X first". Only menus that carry setup items read the checklist (Trust menus and roles without the school setup group do not).
14. **Reused kit:** the page header actions now wrap on a phone (shared `PageHeader` fix).
15. **Flow 10b (ID cards and certificates) is out of scope** (user, 2026-10-18): the two Students menu items were removed from `navigation.ts`.

## 14. API contract (mock mirrors REST; `VITE_API_MODE=http` stays possible)
All paths under the API base. Errors use the shared shape `{ code, message, fields? }`. Types: `src/api/dto/setup.ts`; client: `src/api/endpoints/setup.ts` (tag `Setup`; the read queries also provide the tags of every flow they read, so any change in staff, years, classes, subjects, allocation, bells or timetables refreshes the checklist).

| Method and path | Who | Returns | Errors |
|---|---|---|---|
| `GET /schools/:id/setup` | anyone who can open the school | `SetupDto`: school, year, ten `steps` (key, number, title, status done/pending/locked, attention, fact, to, action, needs, lockedReason, hasData), done, total, percent, state, readyAt, attentionStep, next, `can { check, copy }`, readOnlyReason | `NOT_FOUND` |
| `POST /schools/:id/setup/check` | Trustee Owner or Full, Principal of the school | `StructureCheckDto`: headline (not_ready, ready, ready_with_warnings, attention), `blocking` (steps not Done, with text and link), `warnings` (department without a head, staff invites not accepted, divisions without a class teacher, affiliation number missing), checkedAt, readyAt, attentionStep | `NOT_ALLOWED` |
| `GET /trust/setup` | trustees | `TrustSetupDto`: counts, school cards (branch-limited trustees see their schools), `can.newSchool`, readOnlyReason | `NOT_ALLOWED` for school roles |
| `GET /schools/:id/setup/copy` | Trustee Owner or Full | `CopyOptionsDto`: other schools of the Trust with each item (count, countText, disabledReason, targetHasData) | `NOT_ALLOWED`, `NOT_FOUND` |
| `POST /schools/:id/setup/copy` body `{ sourceSchoolId, items[] }` | Trustee Owner or Full | `CopyResultDto`: `copied[]` (key, label, text) and `skipped[]` (key, label, reason) | `VALIDATION_ERROR` (no item, same school, school of another Trust, an item the source has none of), `NOT_ALLOWED`, the school lock codes of Flow 4 |

Tests: `src/mock/setup.test.ts` (18 tests: ten steps and facts, Teacher allocation Pending with a Locked Timetables, a fresh school with the "!" that does not lock, the full cycle Structure ready, stored once, back to Needs attention, the check and its permissions, Trust counts and archived schools, view-only, copy items, copy rules and skips).

## 15. Sources
SRS Phase 11 (US-11-01 to US-11-08, FL-11-01 to FL-11-04, FR-11-01 to FR-11-13, BR-11-01 to BR-11-08); Flow 3 screen 1 (Trust-level checklist); Flow 4 brief (Mark Live, UDISE rule); Flow 5, 6, 7 briefs (Done definitions); user answers 2026-10-10.
