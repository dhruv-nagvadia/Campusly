# Flow 15: Exams, marks, results, report cards (briefs written 2026-10-23, nothing built)

SRS phases 36 to 40 (exam setup and date sheets, marks entry, results to parents, report cards and HPC, parent and student app v3), read in full. Phase 35 (Staff app) is not part of this flow. Documents only until 2026-10-23; since then the Part 15a-1 contract (DTOs, hooks, routes, menu, stub pages; section 19 of the 15a brief, screen docs a1 to a6) exists. No mock and no real page yet.

## Why three files, not one
The flow is about 154 hours and about 61 screens. One brief would be over 1,200 lines and could not be read in one sitting by a build agent. The three files follow the three hand-offs that really exist in a school (setup, then marks, then publication), each owns its own ids, and each can be built and tested alone:
| File | Owns | Rule ids | Decisions and questions | Screens |
|---|---|---|---|---|
| [0-requirements-15a-exams-datesheets.md](0-requirements-15a-exams-datesheets.md) | Exams, papers, scheme and grading, term formulas, date sheet, hall tickets, seating, invigilation, calendar entries | R1 to R42 | D1 to D14, Q1 to Q22 | a1 to a18 |
| [0-requirements-15b-marks.md](0-requirements-15b-marks.md) | Marks entry, import, progress, moderation, lock, change after lock | M1 to M37 | D15 to D26, Q23 to Q38 | b1 to b15 |
| [0-requirements-15c-results-reportcards.md](0-requirements-15c-results-reportcards.md) | Publishing results, parent and student views, re-checks, report cards, HPC, board results | P1 to P25, C1 to C30 | D27 to D40, Q39 to Q62 | c1 to c28 |

Decision and question numbers run on across the three files (D1 to D40, Q1 to Q62) so one number means one thing. Partner-list lines are #149 to #177 (#174 to #177 from the 15a-1 contract) in `docs/reference/design-partner-questions.md`.

## Parts, order and hours
| Order | Part | Content | Hours | Test group |
|---|---|---|---|---|
| 1 | **15a-1** | Exam setup, papers, starter pack, scheme and grading, term and year formulas, settings | 16 | `15a-1` |
| 2 | **15a-2** | Date sheet, clash checks, hall tickets, seating, invigilation, calendar hook, Exams tab for parent and student | 20 | `15a-2` |
| 3 | **15b-1** | Open marks entry, sheets and grid, import, progress, enter on behalf, send back, reminders | 22 | `15b-1` |
| 4 | **15b-2** | Lock and unlock, change after lock (approvals action), moderation, register export, settings | 14 | `15b-2` |
| 5 | **15a-3** | Seating planner, invigilation, link to On duty (13e), teacher duties page, room lists and door notices (after the core path; can run beside 15b) | 10 | `15a-3` |
| 6 | **15c-1** | Results to parents, acknowledgement, tracker, re-check, withdraw, guardian limit | 22 | `15c-1` |
| 7 | **15c-2** | Report card templates, class inputs, checklist, print, bulk generate | 24 | `15c-2` |
| 8 | **15c-3** | HPC, publish and reissue, correction, hand-over, family report card views | 16 | `15c-3` |
| 9 (optional) | **15c-4** | Board result import and scanned answer sheets | 10 | `15c-4` |
Total about 154 hours (144 without 15c-4). Each part brings one `DB_VERSION` bump (37 onward), a small demo seed and its own test group; run only the current group (`npm run test:flow -- 15a-1`), the full suite in parts only when the flow is done. Rule: max 2 to 3 agents at once, one part at a time (backend plus 1 to 2 UI agents).

## Dependencies
- 15a-1 needs Flow 6 (classes, subjects, terms), Flow 7 (allocation), Flow 11 approvals (new action types arrive in 15b-2 and 15c).
- 15a-2 needs the Flow 14a-3 calendar hook (small change: a `silent` option) and the Flow 14a delivery engine (small change: an `urgent` flag for date changes under 24 hours).
- 15b needs 15a-1 and 15a-2 (last paper date); 15b-2 needs the approvals action `marks_change`.
- 15c-1 needs 15b-2; 15c-2 needs 15a-1 and 15b-2; 15c-3 needs 15c-2; 15c-4 needs 15c-1.
- Small changes in earlier flows, all listed in the briefs: Flow 9 optional fields (`nameGu`, `boardRollNo`) and `resultsBlocked` on a guardian; Flow 13 `tallyOf` with a `from` date; Flow 11 four new approval action types.
- Downstream: Flow 16 (promotion, year rollover, transfer certificates) reads the final result per student and year; Flow 17+ health module, reports and dashboards.

## Questions for the user (max 8, with recommended defaults)
The school-only questions (about 60) are already on the partner list. These eight are yours to decide; build starts with the defaults.
1. **Split.** Build as 15a, 15b, 15c in the order above, 15c-4 (board results, answer sheets) last and optional? Default: yes (Q1, Q23, Q39).
2. **Exam cell.** A setting of named members plus the Vice Principal and leaders in scope, not a new role key? Default: yes (Q2).
3. **No PDF, QR or Excel dependency.** Print view that saves as PDF, CSV for lists, a verification code with a public check page instead of a QR image? Default: yes (Q15, Q31, Q54).
4. **No hold for fees** on hall tickets, results or report cards (needs a legal check before any switch)? Default: no hold built (Q11, Q47, Q58).
5. **Two small engine changes** in finished flows: calendar `silent` option and delivery `urgent` flag? Default: yes (Q16, D10).
6. **Approvers.** A marks change when the Principal is away or is the maker goes to a Trustee Approver, a Vice Principal does not approve; a Principal who is also a class teacher may publish their own class's report cards after a confirmation line? Default: yes (Q27, Q61).
7. **Student field Name in Gujarati** (plus board roll number for Classes 10 and 12) added to the student record, with static Gujarati labels on the GSEB starter card? Default: yes (Q56, Q59).
8. **Wording and rank.** Signature line "Issued electronically by {name}, Principal" (not "digitally signed") and rank as a switch that is off by default? Default: yes (Q41, Q52).

## Could not be read or confirmed
All SRS phases 36 to 40 were read. The legal points (CBSE and GSEB grading scales, RTE no-detention changes, CBSE merit lists, PARAKH Holistic Progress Card, IT Act signatures, DPDP Act for child data) rest on search summaries only; official texts were not read and every such point is a question for the school to confirm, not a rule. No official HPC text is shipped.
