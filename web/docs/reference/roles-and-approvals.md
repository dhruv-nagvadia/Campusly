# Roles, role views and approvals

Raised 2026-10-10: not only the menu but the whole view changes by role (a Trustee sees requests to approve, staff raise requests). This file is the shared model every flow follows. The Release 8 prototype ([release8-feature-map.md](release8-feature-map.md)) is the layout reference; the SRS phases cited below are the source for rules.

## 1. The model
A role workspace = **shell + menu + Home + role-states of shared screens**, plus the request loop.
1. **Home per role.** First screen after sign-in. Same layout, different tiles and lists. Built in the first flow where that role acts; later flows add theirs.
2. **Request loop (maker and checker).** Any action that needs approval creates a Request: number `REQ-nnnn`, type, subject, maker, checker, old and new value, reason, document, status, due date, activity list.
   - Statuses: Pending, Info requested (checker asks the maker), Approved, Rejected, Withdrawn, Expired.
   - The maker sees it in **My requests** and can withdraw. The checker sees it in **Approvals** (Approve, Reject with reason). Approve is disabled for the maker with the line "You raised this request. Someone else must approve it."
   - A Principal as maker sends the request to a Trustee. Notifications go both ways.
3. **Role-states of a shared screen.** Same page; per role the buttons, fields and tabs change: hidden, disabled with a reason, or replaced by "Request ...". Example: the Accountant sees "Request cancel" on a receipt, the Counsellor sees it disabled.
4. **Role entry points.** Each role starts at its own Home and sees only the paths it can take.

One shared **Approvals inbox** serves every request type, with a category filter. Two lists: "Waiting for you" and "Others", plus a badge count in the menu (it adds admissions awaiting the Principal, record corrections, certificates awaiting signature and requests). The maker side is "Approval requests" with Open / Mine.

## 2. What the SRS says (phases 4, 5, 12, 13, 14, 15)
- Maker and checker: the person who raised a request cannot approve it.
- Every designation has a **Reports to** line, used for leave, approvals and escalation (US-05-06). Every department has a head, so approvals know where to go (US-05-04).
- When a Principal or leader changes, pending approvals move to the new Principal and the count is shown.
- Only the Principal decides admissions; management quota needs a Trustee (Owner or Approver) after the Principal (BR-15-05).
- Enquiry follow-ups overdue more than 3 days notify the Administrative Officer and the Principal.

## 3. Approval catalogue (checklist; each flow adds its rows)
| # | Request type | Maker | Checker | Flow |
|---|---|---|---|---|
| A1 | Student record correction | Administrative Officer | Principal (Trustee Owner as alternate) | 9 |
| A2 | Unlock roll numbers after marks exist | Coordinator, Administrative Officer | Principal | 9 |
| A3 | Age relaxation | Counsellor | Principal | 10 |
| A4 | Admission decision | Administrative Officer (sends) | Principal; Trustee for management quota | 10 |
| A5 | Out-of-order waitlist offer | Administrative Officer | Principal (note required) | 10 |
| A6 | Registration fee receipt cancellation | Counsellor, Accountant | Principal or Accountant approver | 10 |
| A7 | Change class teacher or allocation | Coordinator | Principal | 7 |
| A8 | Replace Principal, add or remove schools, trust documents | Owner, Trustee | Approver | 3, 4 |
| A9 | Leave, concessions, fee waivers, certificates, refunds, purchases, expenses, payroll | Staff, Teacher, Accountant | Reports-to or Principal, by the rules matrix | later |

## 4. Approval rules (Release 8 model)
A matrix of **action × amount band → checker role**, with OTP required above an amount per action. Example: concession up to ₹5,000 Principal, above that Trustee; refund always Trustee; receipt cancel Principal. Actions: concession, receipt cancellation, refund, late fine waiver, fee structure, purchase, expense, payroll, plus the admission actions above. Fee structure is two steps (Principal reviews, then a Trustee). Trustee approvers are members at Owner or Approver level plus an optional delegate until a date. Built in flow 11.

## 5. Home content per role (source-backed items only)
| Role | Home tiles and lists |
|---|---|
| Trustee Owner / Full access | Schools summary, setup, plan, members; Waiting for you (A8 + management quota) |
| Trustee Approver | Same, read-only + Waiting for you (A4 management quota, A8) |
| Trustee View only | Read-only summary with banner "You have view-only access." |
| Principal | Waiting for you (A1 to A5, A7), admissions funnel and seats, attendance today, fees today, alerts |
| Administrative Officer | Setup checklist, applications by stage, documents to verify, follow-ups overdue, My requests |
| Counsellor | My follow-ups today, visits today, my applications, My requests |
| Receptionist | Add enquiry, visits today, enquiries today |
| Accountant | Fees today, registration fees, cancel requests, defaulters |
| Coordinator | Interactions today, divisions to place, timetable gaps |
| Teacher (phone and web) | Today (timetable, tasks), attendance to mark, My requests (leave) |
| Parent (phone) | Child switcher, fees due, attendance, offer or admission status |

## 6. Workspace and menu rules (Release 8)
- One person can hold several roles (Trustee, Principal, Teacher, Parent). After sign-in the person chooses a workspace; the account menu can switch without a new code.
- The menu differs by workspace (`src/app/navigation.ts`): Teacher 7 items; Front desk only enquiries and applications; Cashier counter, dues, requests; Accountant adds fee setup, money out, reports; Principal starts with Today (Approvals badge); Trust repeats the school menus under a school label and adds Approval rules and Subscription and billing. A Trustee with View only does not see Approvals or Approval rules.
- Permissions are plain predicates on the workspace (`canCollect`, `canFeeSetup`, `isTrustApprover`, ...): controls are hidden or disabled with a reason.
- Management app (phone) for Principal and Trustee: Today, Approvals with OTP, Dues, same rules as web. Built with the apps.

## 7. Open points
- Which roles get a full Home in flow 10: Principal, Trustee, Counsellor, Receptionist (proposed: all four).
- Reports-to and department head decide the checker; Principal and Trustee are fixed for admissions. Confirm per request type when each flow is briefed.
- Future (not this release, but nothing may block it): delegation and out-of-office approver, escalation after N days, multi-step chains, bulk approve, request SLA report, audit export, support "view as" with an owner grant (BR-01-06).
