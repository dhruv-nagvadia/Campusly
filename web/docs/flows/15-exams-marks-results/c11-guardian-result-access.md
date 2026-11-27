# C11. Guardian result access (limit)

Flow folder: `15-exams-marks-results` | Brief: `0-requirements-15c-results-reportcards.md` (sections 4 P12, 22 RS20, RSD12, RSD19) | Part: **15c-1** | Surface: responsive web.

| Screen | Route | Entry |
|---|---|---|
| **C11 Limit control** | the Family tab of a student (Flow 9 student profile) | A **Results access** row on a guardian |
| **C11 Approvals card** | `/school/approvals?type=results&request=` | The Principal's (or a Trustee's) inbox |

Code: `src/features/exams/results/parts/GuardianResultsLimitControl.tsx` (to build; modelled on `src/features/diary/parts/NotesBlockControl.tsx`); the card in `src/features/approvals/parts/RequestPanel.tsx`. Call: `PUT /schools/:id/students/:sid/guardians/:gid/results-limit` (`useSetGuardianResultsLimitMutation`); `GuardianDto.resultsLimit` carries the state.

Who sees it: the **Administrative Officer** and the **Principal** see the control and the state (no one else sees it, not even a Teacher). The **Principal** decides a request; a **Trustee** decides the Principal's own request.

## Purpose
When a court order or the school's decision says one guardian must not receive a child's results, the office proposes it and the Principal approves, without telling the other guardian.

## Content
1. On a guardian row: "Results access: Allowed" or "Limited (no access to results)", with the reason and letter reference when limited, and a pending state "Request RQ-0123 awaits the Principal".
2. Button **Limit results access** (or **Restore results access**) opening a drawer: "This guardian will not see results, result messages, reminders or report cards of {student}. The other guardian is not told."; **Reason** (required, 10 to 200 characters, counter), **Letter reference** (optional), **Send for approval**, **Cancel**.
3. The Approvals card: title "Limit results access for {guardian}, {student}"; lines: student, guardian relation (no phone number), reason, letter reference; **Approve**, **Reject** (note 3 to 200 characters).

## Rules and validation
- One request covers one direction (limit or restore) and one guardian; one open request per guardian (`REQUEST_PENDING`); `ALREADY_LIMITED`, `NOT_LIMITED`; `REASON_REQUIRED`.
- The effect starts on approval; the maker never approves; the decision is told to the maker (RS20).
- When the limit leaves no guardian who can receive results, the answer carries `warning` "No guardian can receive results for {student}."
- A limited guardian gets state `limited` in c9 and 404 on a result by id; the student's login is not affected.
- Both directions are logged; no mobile number appears in any text.

## States to build
Loading, allowed, limited, pending, sending, error in the drawer, request approved or rejected (control updates), warning shown after sending; Light and Dark; 375, 768, 1440, 1920.

## Locked fields
The button is disabled with "A request is already waiting." when pending; hidden for other roles.

## Responsive
375: drawer fills the screen; 768 and up: right drawer 28 rem.

## Accessibility
The drawer is labelled "Limit results access"; the counter is announced politely; the state text is not colour only.

## Downstream
Changes c9 (list state `limited`), stops result messages, reminders and, later, report cards (15c-2) for that guardian; writes `GuardianRecord.resultsBlocked` on approval.

## Role differences
Administrative Officer proposes. Principal proposes (goes to a Trustee) and approves. Trustee approves the Principal's own request. Others: none.

## Exact copy
- Results access · Limit results access · Restore results access · Letter reference · Send for approval
- The other guardian is not told. · No guardian can receive results for {student}.

## Built
Built (2026-10-25): `parts/GuardianResultsLimitControl.tsx` under NotesBlockControl on the Family tab (drawn only when the server sends `resultsLimit`: Administrative Officer and Principal). Switch, state badge, reason line, pending-request link, reason drawer (10 to 200, letter ref up to 60), warning after send. Approvals: `guardian_result_limit` cards (Reject note 3 to 200, no Ask info). Gap: `FamilyDto.can` has no results flag, so `locked` follows `can.blockNotes`. Not browser-checked. UI test: `results/results.ui.test.tsx`.
