# Platform admin: requirements memory map

Single source of truth for the platform console (admin) requirements. Built after the client flows, on the same shared kit and tokens.
Check this file BEFORE building a screen and update the status column AFTER. Research basis: `research.md` in this folder. Rules: `AGENTS.md` and `docs/rules/`.

## 1. Domain model (decided 2026-10-07)

```
Platform (software owner: super admins, support, finance)
 └── Organization   (trust / society / school group / chain; the CUSTOMER and BILLING entity)
      ├── Contract: plan, billing cycle, trial, invoices, payment method, DPA signed, GST details
      ├── Organization admins (can see all schools of the org)
      ├── Defaults: branding, modules, security policy (SSO, MFA), data-retention
      └── School 1..N (campus; the OPERATING entity)
           ├── Board, address, strength, domain / subdomain, academic year
           ├── Module overrides (within the org plan), usage and limits
           └── Users: principal/school admin, staff, teachers, parents, students
```

Hard rules that follow:
- R1  An organization MUST exist before a school. Onboarding order: Create organization → Add school(s) to it. A school without an organization cannot be created. A single-school customer still gets an organization (type "Single school").
- R2  Plan, subscription, invoices and payment live on the ORGANIZATION. Schools inherit the plan; schools can only toggle modules the plan allows.
- R3  Lifecycle cascades downwards: suspending or closing an organization suspends or closes every school in it (confirm dialog lists the affected schools and users). A school can be suspended alone.
- R4  Every school screen shows its organization (breadcrumb: Organizations / Org / School). Every organization screen shows its school count and total students.
- R5  Seat and student limits are checked at organization level (sum of schools).

## 2. Cross-cutting design rules

- R6  Shared components and tokens only, Light and Dark OLED. Anything missing is added to the shared kit first (`src/components/ui`), never built ad hoc in a page.
- R7  Screens use school wording and demo names (see `docs/rules/5-content-and-data.md`). The generic-copy rule applies only to the landing page.
- R8  Every list screen has these states: default, loading (skeleton), empty (no data yet), no results (filters), error. Every form has default, filled, error, submitting, success.
- R9  Every destructive or access-changing action needs a confirmation modal: reason (required), typed confirmation for irreversible ones, effect summary, and an audit-log note ("will be logged").
- R10 Session control exists at 4 levels: platform (all), organization, school, single user. Force logout, revoke token, block login, idle policy.
- R11 Each screen has a click path in the prototype (navigate-to / open-overlay). Dead ends are bugs.
- R12 Sensitive actions (impersonate, delete data, suspend org, change security policy) require step-up verification (OTP) in the flow.
- R15 Owner mobile change (flow 1 brief Q7, 2026-10-09): only platform support changes an Owner's registered mobile, from the organization detail, through a support ticket with identity checks; the change needs step-up verification and is logged, and the old number's sessions end.
- R16 Console sign-in (flow 1 brief Q5): email + password, then an authenticator code (SMS fallback, 10 backup codes); a lost authenticator is reset by another platform admin.
- R14 Production polish: 1440 grid, 16 px gutters, token spacing, no clipped or overlapping text, chips hug their text, links never overlap icons.

## 3. Status states per entity

| Entity | States |
|---|---|
| Organization | Draft, Trial, Active, Past due, Suspended, Closed (offboarding) |
| School | Draft, Trial, Active, Past due, Suspended, Inactive, Offboarding |
| Admin user | Invited, Active, Locked, Disabled |
| Session | Active, Idle, Revoked, Expired |
| Invoice | Draft, Open, Paid, Overdue, Failed, Refunded |
| Ticket | New, Open, Waiting, Resolved |

## 4. Screen and state checklist

Nothing below is built yet (only console sign-in, second step and authenticator setup exist, in flow 1). The list is the requirement checklist for the console flows.

Legend: [ ] to build, [x] built and checked (Light + Dark)

### Auth
- [ ] Sign in, Sign in error, Two-step verification, Two-step error (OTP cells in error), Forgot password, Reset link sent, Set new password, Session locked, Account locked

### Control room
- [ ] Overview
- [ ] Organizations (list), Loading, Empty, Error; Organization detail, Organization detail suspended; Create organization step 1, 2, success
- [ ] Schools list (default, bulk, no results; organization shown under school name); School detail (default, suspended, modules, viewing as admin; breadcrumb shows organization)
- [ ] Onboard school: step 1 select organization, 2 school details, 3 plan and modules (inherited), 4 admin and review, success
- [ ] Plans (3 plans + module matrix), Billing (KPIs, invoices), Live sessions

### Platform
- [ ] Feature flags, Team and roles, Audit log, System health, System info (maintenance)

### Operations
- [ ] Announcements, Support inbox, Settings (session policy, API keys, IP allowlist), Data and compliance

### Modals and overlays
- [ ] Suspend organization, Suspend school, Force logout, Impersonate, Step-up verification (OTP), Invite admin
- [ ] Reactivate organization, Reactivate school, Offboard school, Change plan, Extend trial, Refund, Revoke API key, Maintenance mode
- [ ] Toasts (success, danger with undo, neutral, warning)
- [ ] Triggers in the prototype for Offboard school (Inactive badge) and Extend trial (Trial badge)

### Prototype (navigate-to and open-overlay)
- [ ] Sign in > OTP > Overview, forgot password > reset > new password > sign in, locked screens
- [ ] Sidebar navigation on every console screen
- [ ] Create organization (1 > 2 > success > add first school) > Onboard school 1 > 2 > 3 > 4 > success > School detail
- [ ] Suspend / reactivate organization and school with confirm overlays
- [ ] Impersonate > step-up OTP > viewing-as banner > exit
- [ ] Force logout, change plan, invite admin, revoke key, maintenance, refund overlays
- [ ] Flows defined: "Platform admin" (start: Sign in), "Onboard organization and school" (start: Organizations)
- [ ] Every screen and modal checked in Light and Dark OLED

### Detail tabs and drawers
- [ ] School detail tabs Users, Activity, Subscription (tab-to-tab navigation)
- [ ] Audit log with event detail drawer (Side panel), Support ticket detail
- [ ] Organization detail tabs Subscription, Admins, Activity

### Also needed
- [ ] Schools filter by organization (Filter chip), invoice detail
- Library parts (table, KPI tile, key-value row, toolbar, modal, stepper, wizard shell, side panel) now exist in the library: use them

## 5. Open questions to confirm with the user (defaults assumed)
- Organization types: Single school, Trust or society, School group (chain), Franchise. (assumed)
- Currency and tax: INR with GST invoices. (assumed)
- Data hosting region: India. (assumed)
- R17 Console first sign-in (flow 1 screen 19): authenticator setup is required before any console page opens; backup codes are shown once, with Download, Copy and an "I saved my backup codes" checkbox; regenerating codes replaces all old ones and is logged.

## Billing settings the console must own (added 2026-10-17)
The client billing is built and reads everything from one catalogue (`GET /billing/catalog`, `CATALOG` in `src/mock/seed.ts`). The console edits these without any client screen change; see `docs/reference/billing-model.md`.
- [ ] Plans: student slabs (limit, price, name), Enterprise by quote; perks bundled with a plan (for example 2,000 message credits with the 1,000 plan)
- [ ] Add-ons: name, unit (per school, per bus, per pack, one time), price, scope (school or Trust)
- [ ] Coupons: percent, flat or free days; validity dates; usage limits (total and per Trust); applies to any, a plan or an add-on; first payment only or renewals too
- [ ] Settings: GST rate, free trial days, go-live window and one-time extension, grace days, renewal reminder days, refund window, slab tolerance, maximum archived months
- [ ] Enterprise requests: list, set the quoted price, send it to the Owner
- [ ] Refunds and credit notes, go-live extension for one school, manual invoice download
