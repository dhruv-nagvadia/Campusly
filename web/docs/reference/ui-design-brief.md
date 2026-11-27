# CAMPUSLY — Complete School ERP UI/UX Design Master Prompt

> **Purpose:** Copy this specification into a design or coding agent, or use it as the authoritative creative brief for a full Campusly UI/UX project.
>
> **Deliverables:** Design-token sheet, full component kit with states, and **11 screens in light and dark modes at desktop and phone sizes**. Include responsive behaviour at tablet and large desktop widths.

---

## 1. Your role and mission

Act as a senior product designer, UX architect, enterprise SaaS design-systems lead, accessibility specialist, and frontend UI engineer. Design **Campusly**, a modern, production-ready School ERP web app for Indian schools, launching with **Gujarat, CBSE and GSEB**.

Produce a unified system, not a disconnected set of attractive mockups. The interface must feel calm, clear, premium, reliable, and immediately understandable to users who may be older or not tech-savvy. Make complex operations feel simple without hiding important safeguards.

**Core rule: one clear primary action per page, visible pending work, consistent components, and concise human language.** Never produce an old-fashioned government portal or a generic flashy admin template.

### Product positioning

- Product: **Campusly**
- Category: School ERP / school operations management
- Market: India; Gujarat first; CBSE and GSEB initially
- Users: trustees, principals, vice principals, office administrators, admissions staff, accountants, cashiers, receptionists, teachers, and HR
- Languages: English first; Gujarati-ready UI and font fallback; extensible to Hindi
- Platforms: responsive web, desktop-first for offices, fully functional on phones
- Brand personality: trustworthy, professional, calm, approachable, organised, modern, intelligent
- Suggested tagline: **“Everything your school needs, beautifully organized.”**

All displayed names, fees, metrics, school names, dates, and approvals are **realistic sample data**, never presented as real production records.

---

## 2. Reference products and what to borrow

Research these products' published UI patterns, where references are accessible. Borrow patterns, **not** brand identity, copyrighted visuals, or exact compositions.

| Reference | Learning objective | Campusly application |
|---|---|---|
| Stripe Dashboard | Clear money hierarchy, reliable transactional operations, filters, receipts | Fees collection, transaction list, refunds, finance metrics |
| Linear | Efficient navigation, focused lists, keyboard-friendly interactions, detail panes | Approvals, tasks, list-detail workflows |
| Shopify Admin / Polaris | Structured administration, form sections, bulk operations, consistent component states | Student directory, admission forms, settings |
| Notion | Calm surfaces, approachable labels, progressive disclosure | Information-heavy profile pages and guidance |
| Teachmint | Indian school-day workflows and relevant metrics | Principal overview, attendance, academic administration |
| Fedena | Breadth of school ERP entities and workflows | Students, exams, fees, staff workflows |
| Other Indian / Gujarat ERPs | Regional terminology, Gujarati readiness, academic-year and fee practices | School context, bilingual labels, instalments |

Aim for **Stripe's financial clarity + Linear's workflow structure + Shopify's admin reliability + Notion's calmness + Indian-school domain realism**, rendered as an original Campusly identity.

Reference starting points: https://stripe.com/ , https://linear.app/ , https://polaris.shopify.com/ , https://www.teachmint.com/ , https://fedena.com/ . For accessibility use https://www.w3.org/TR/WCAG22/ and WAI-ARIA Authoring Practices https://www.w3.org/WAI/ARIA/apg/ .

---

## 3. Brand and visual direction

### Style

- **Premium operational SaaS**, not educational cartoons, dense legacy ERP, decorative neumorphism, or glassmorphism.
- Light neutral backgrounds, white cards, rich navy text, nuanced blue accents; dark mode uses deep navy surfaces rather than pure black.
- Restrained 1px borders, subtle elevation for overlays, tidy iconography, intentional whitespace.
- Small consistent radii, no random gradients, neon colours, heavy shadows, oversized illustrations, or tiny labels.
- Prefer an abstract connected-campus / linked-institution Campusly mark rather than a generic graduation cap; create clear wordmark and monochrome variants.
- Provide contrast-safe semantic colours and reserve red for errors/destructive actions, amber for warning, and green for success.

### Brand colours and semantic token seeds

These are **seed values**, not guaranteed accessible pairings. Validate every foreground/background combination and adjust tokens where needed.

| Semantic role | Light | Dark |
|---|---|---|
| Primary brand / action accent | `#275DCE` | `#91B4FF` |
| App background | `#F5F7FB` | `#101827` |
| Main surface | `#FFFFFF` | `#1C293C` |
| Secondary surface | `#F0F3F8` | `#243247` |
| Primary text | `#152238` | `#F2F6FC` |
| Secondary text | `#55657B` | `#B5C3D7` |
| Border | `#DFE5EF` | `#344257` |
| Selected nav background | `#E8F0FF` | `#233C61` |
| Selected nav foreground | `#214FAD` | `#C4DAFF` |
| Success accent | `#16805D` | `#66DBAA` |
| Warning accent | `#996000` | `#F5C56B` |
| Danger accent | `#BA3342` | `#FF8894` |

Build a comprehensive primitive and semantic palette, including blue 50–900, neutral scale, success/warning/error/info scales and their `foreground`, `background`, `border`, `hover`, `pressed`, `selected`, `disabled`, `focus` variants. Never use inaccessible combinations (e.g. white text on a pale blue button). Distinguish `brand-accent` from `action-filled-background` where necessary.

Example token groups:

```text
color.bg.canvas
color.bg.surface
color.bg.surface-raised
color.bg.surface-muted
color.text.primary
color.text.secondary
color.text.inverse
color.border.default
color.border.strong
color.action.primary.bg
color.action.primary.fg
color.action.primary.hover
color.action.primary.pressed
color.action.disabled.bg
color.focus.ring
color.status.success.bg
color.status.success.fg
color.status.warning.bg
color.status.warning.fg
color.status.error.bg
color.status.error.fg
color.chart.series.1 ... .6
```

**Charts:** provide a colour-blind-conscious categorical series palette in both themes, along with line styles, markers, accessible data labels and table equivalents. Do not communicate meaning solely by hue.

### Typography

- Latin font: **Inter**; Gujarati: **Noto Sans Gujarati**; suitable system fallbacks.
- Font weights: 400, 500, 600, 700.
- Suggested type scale: display `36/44`; page title `28/36`; section heading `20/28`; card heading `16/24`; body large `16/24`; body `14/22`; helper `13/20`; caption `12/18` (size/line-height px).
- Important input and primary workflow text should generally be 16px where space permits. Do not set essential content in tiny caption text.
- Use tabular numerals for currency, dates, attendance counts and financial reports.
- Allow Gujarati strings to expand and wrap without clipping; never hardcode content-dependent pixel heights.

### Spacing, shape, depth, motion

- Spacing scale (px): `4, 8, 12, 16, 20, 24, 32, 40, 48, 64`.
- Radius: `6` small, `8` input/button, `12` card, `16` large card/dialog, pill `9999`.
- Control heights: default `44–48px`; smaller variants only where accessible and appropriate.
- Sidebar desktop width: approximately `256px`; content constrained for readability on very wide monitors.
- Shadows: `xs`, `sm`, `md`, `lg`, used lightly; prefer borders on normal cards.
- Motion tokens: fast `120ms`, normal `180ms`, slow `240ms`; reduced-motion alternative mandatory.
- Use only design tokens, no one-off spacing, colours, shadows, font sizes, or animation curves.

---

## 4. Responsive behaviour and accessibility

Design at **375px phone**, **768px tablet**, **1440px laptop**, **1920px wide desktop**. Breakpoints at **640 / 1024 / 1536px**. Show phone and desktop mockups for *every* screen in *both* themes; document tablet and 1920px adaptations.

- No horizontal *page* scrolling; wide data tables become labelled, structured cards on phones.
- Desktop: full sidebar, breadcrumb/top bar, flexible multi-column content.
- Tablet: collapsible side navigation / rail, responsive grid.
- Mobile: labelled drawer navigation, single-column flows, full-width or reachable CTAs, sheet-based filters.
- Do not make essential functionality desktop-only.
- Side panels become accessible full-screen drawers or stacked detail pages on phones.
- Ensure 200% zoom and text resizing remain usable; make long Gujarati labels wrap.
- Preserve focus and scroll positions appropriately, avoid layout jumping, provide safe-area support.
- Meet **WCAG 2.2 AA**: text contrast >= 4.5:1 (normal), meaningful non-text contrast >= 3:1, visible keyboard focus, semantics/labels, screen-reader announcements, reachable controls and error guidance. Prefer >=44px frequently used click/touch targets; assess WCAG 2.2 minimum target rules where applicable.
- Full keyboard support for forms, menus, dialogs, tabs and tables. Correct focus trap/return for modals and drawers.
- No status by colour alone: pair colour with readable text and/or icon.
- Ensure loading, empty, filtered-empty, permission-locked, error and offline/retry states.
- Dates: Indian readable format, e.g. **Fri, 20 Nov 2026** (do not incorrectly call 20 Nov 2026 Thursday); money with Indian grouping: **₹1,24,500**; school academic year example **2026–27**.
- Use realistic Indian names such as Aarav Patel, Diya Shah, Riya Desai, Vivaan Mehta, Kavya Joshi and Dev Trivedi.

---

## 5. Application shell

### Left sidebar

Top: Campusly wordmark / icon; grouped navigation with readable labels; active state has icon, text and selected background. Include badges for actionable counts (e.g. **Approvals 18**) and muted **Soon** tags for unavailable modules. Do not render unavailable features as enabled.

Navigation groups:

- **Today:** Overview, My Tasks, Approvals (18)
- **Admissions:** Enquiries, Applications, Admission Pipeline
- **Students:** Student Directory, Student Profiles, Documents
- **Fees:** Collect Fees, Transactions, Fee Reports, Refunds
- **Attendance:** Student Attendance, Staff Attendance, Substitutions
- **Academics:** Classes, Timetable, Exams, Results
- **People:** Staff, HR, Leave Requests
- **Administration:** Settings, Roles & Permissions, Audit Logs
- **Coming Soon:** Transport, Library, Hostel

Sidebar bottom: user card with initials/avatar, name, role, current school and profile menu. Role-based permissions affect what is shown (not merely disabled actions).

State designs: default, hover, pressed, active, keyboard focus, disabled, expanded/collapsed, mobile drawer open/closed.

### Top bar

- Breadcrumb showing **Trust / School / Current area**.
- Switchers: trust/school (if permitted) and **Academic Year 2026–27**.
- Global search by student, admission number, guardian, staff or transaction, respecting permissions.
- Notifications with unread count and meaningful category grouping.
- Light/dark toggle; profile menu.
- On phone, retain clear context without cramming everything into one row. Move supporting controls into menus appropriately.

### Page structure

Every screen: meaningful title, one-sentence subtitle, **one primary action** on the right (or reachable mobile position), optional contextual secondary actions. Use consistent top spacing, card padding, section titles, filters and action locations.

---

## 6. Screen 1 — Sign in

**Purpose:** Secure, welcoming phone/OTP sign-in. **No metrics or fake statistics.**

Desktop: two-column composition. Left brand panel with Campusly logo, headline **“Your school, beautifully organized.”**, brief description and three points: **Everything in one place**, **Built for Indian schools**, **Secure and easy to use**. Use subtle original abstract illustration/pattern rather than cartoon students. Right clean sign-in card.

Flow:
1. Mobile input with fixed **+91** prefix, sensible format/validation; primary **Continue**.
2. Six-digit OTP segmented entry with keyboard paste/autofill and accessible labels; change number, resend countdown, **Verify and Continue**.
3. Include default, focus, typing, validation, incorrect OTP, expired OTP, rate-limited, network error, verifying, successful and resend states.

Never show the actual server OTP or imply client-only verification is secure. On phone, keep the identity compact and form dominant; prevent keyboard overlap and ensure 44px+ targets.

---

## 7. Screen 2 — Principal Home

Greeting **“Good morning, Dr. Mehta”** and school/academic-year context. Focus on what a principal should act on **today**.

Top stat cards (illustrative): **Students 2,486; Staff 142; Attendance Today 94.8%; Fees Collected Today ₹1,24,500**. Each with meaningful icon, label, large value and small relevant context. Do not imply comparisons unless defined.

Prominent **Needs Your Attention** / approvals section: fee concessions, leave, refunds, record changes with counts and **Review Approvals** action. Fee collection trend chart with period selector and proper axes/rupee formatting. Attendance by class with present, absent, late and percentage. Quick actions: **Find Student**, **View Approvals**, **Admissions**, **Attendance Report**, **Manage Substitutions**. Keep dashboard uncluttered and actionable.

Provide states for no approvals, delayed metrics, partial-data warning, loading and failed sections. Desktop two-column lower sections; phone stacked KPI cards and task-first sections.

---

## 8. Screen 3 — Trust Home

Title **Trust Overview**. Trustee sees all authorised schools in one consolidated dashboard.

Show trust-wide totals: schools, students, staff, collection and pending approvals. School comparison with rows/cards for **Sunrise Public School**, **Shree Vidya Mandir**, **Green Valley Academy**, **Saraswati Higher Secondary School**, including board, total students, attendance, collection, pending approvals and meaningful operational status.

Include school-wise fee-collection chart or readable bar visualization, clear reporting period, outstanding dues and school-specific approval summaries. Allow drilling into individual school context with unmistakable switch indicator. Never infer entire school health from one indicator. Phone uses structured school cards and an approval list.

---

## 9. Screen 4 — Students list

Title **Students**; subtitle; primary **Add Student**. Search by student name, admission number, guardian mobile. Filters: class, section, academic year, student status; sort; visible applied-filter chips; clear filters; role-gated export.

Desktop data table columns: selection, student name/avatar, admission number, class/section, guardian, contact, status, row actions. Show sorting controls, row selection, bulk action bar, pagination and result range **Showing 13–24 of 137 students**. Provide default, hover, focus, sorted, selected, loading/skeleton, empty, filtered-empty, error/retry, permission-locked states.

Student statuses: Active, Inactive, Transferred, Graduated, Pending Verification — each with readable label and accessible styling.

Phone: **student cards** instead of horizontal table, searchable, filters in drawer, meaningful primary action, accessible bulk selection and pagination/load-more behaviour.

---

## 10. Screen 5 — Student profile

Header: student avatar/initials, name, admission number **SPS-2026-1042**, class **8-A**, Active chip, current academic year, context-appropriate edit/action menu.

Tabs: **Details / Family / Fees / Attendance / Exams / Documents**, designed with scrolling/tab overflow that remains usable on mobile, accessible tab semantics and clear active state.

- Details: personal and academic fields, DOB, admission date, address.
- Family: guardians, relationships, contact methods, emergency contact.
- Fees: payable, paid, pending, instalments, transaction and receipt history.
- Attendance: percentage, monthly summary and daily records.
- Exams: examinations, subject results, grades, status and academic year.
- Documents: type, upload date, verification, preview/download actions.

Protect private student data with permission-aware display; do not reveal sensitive details to unauthorised roles. Prefer grouped cards and progressive disclosure over a single giant form.

---

## 11. Screen 6 — Collect fees / cashier counter

**Highest-priority transactional screen.** Goal: fast, unambiguous, reliable fee collection with auditability.

Desktop: main left area for student lookup and fee selection; right sticky-but-non-obstructive payment summary. Mobile: stepwise screen with sticky total/action summary.

Workflow:
1. Find student by name, admission number or parent mobile; show multiple matches with identification details.
2. Show student identity, class and total outstanding.
3. List selectable dues/instalments with fee head, period, due date, original amount, concession, already paid, outstanding, and selection control.
4. Select payment mode: Cash / UPI / Card / Bank Transfer / Cheque; show relevant fields and mode-specific verification.
5. Show transparent calculation: e.g. **Selected ₹20,000 – Concession ₹1,500 = Payable ₹18,500** (with clear handling of pre-existing reductions).
6. Primary **Collect ₹18,500**; review confirmation where necessary.
7. On verified successful transaction, show receipt preview with receipt number, school, student, academic year, fee heads, payment mode, timestamp, amount, printable/downloadable receipt, **Collect Another**.

Include payment processing, failed, unknown/unconfirmed, reconciliation-needed, network interruption, stale dues, duplicate payment prevented, locked period, partial payments where permitted, cash-change handling if supported, refunds and permission restrictions. **Never encourage duplicate collection after uncertain payment status.** Use Indian currency grouping throughout. Receipt must have print-friendly layout.

---

## 12. Screen 7 — Admissions pipeline

Title **Admissions**; primary **New Enquiry**. Stages: **Enquiry → Contacted → Application Started → Documents Pending → Under Review → Offered → Admitted**. Provide counts, stage histories, filters, assigned staff and due follow-ups.

Offer pipeline board and accessible list view. Each enquiry card: student, applying class, guardian, contact, stage, assignee, next follow-up. Do not make drag-and-drop the only method of moving records.

**Seat availability per class:** total capacity, occupied and available seats, waitlist if relevant, labelled progress bars. Include reminders, document checks, duplicate-enquiry indication, no seats available, admissions closed and permissions states.

Phone: stage selector/tabs with vertically stacked cards rather than forced horizontal Kanban scrolling.

---

## 13. Screen 8 — Attendance

Title **Mark Attendance**. Select date, class/section and subject/period if applicable. Show summary: total, present, absent, late, not marked.

Primary high-frequency action **Mark All Present**, then easily mark exceptions. Roster rows show roll number, student avatar/initials, name and large **Present / Absent / Late** controls. Every status remains legible without colour alone.

Include sticky **Save Attendance** (phone), changed/not-saved state, saving, success, failure with retry, already submitted, locking rules, absent reason where applicable, permissions and date correction restrictions. Do not silently overwrite previously recorded attendance. Make one-handed marking easy and avoid tiny targets.

---

## 14. Screen 9 — Substitution board

Title **Teacher Substitutions**. Summary: uncovered periods, assigned, pending, and available teachers. Today’s uncovered period cards: class/section, subject, period/time, original teacher, permitted reason/context.

For each period display suggested free teachers **ranked with reasons**, using availability, teaching subject, period overlap, existing timetable, workload and eligibility. Sample explanation: **“Recommended — teaches Mathematics and is free during Period 4.”** Do not show fabricated AI confidence percentages.

Actions: **Assign Teacher**, **View Timetable**, **Other Options**, **Confirm Assignment**. Include double-booking prevention, conflict warning, no matching teacher, manual override if authorized, assignment confirmation, rollback/reassignment and audit trail. On phone use card stack and teacher selection sheet.

---

## 15. Screen 10 — Approvals inbox

Title **Approvals**; subtitle **Review requests and take action**. Top counts: Pending, Urgent, Returned, Approved Today.

Desktop split view: searchable/filterable request inbox on left; selected request detail on right. Filters: status, request type, school, priority, date. Request types: fee concession, refund, leave, marks change, student record correction.

Each list item: request title, requester, school, submission date, type, status, priority, amount/impact where relevant. Detail panel contains:
- Request summary and reason
- Requester details and target student/staff reference
- Before/after values for marks or record changes
- Money impact for concessions/refunds
- Supporting attachments
- Prior decisions and audit timeline
- Policy/permission notes and any missing information
- Comment composer
- Primary **Approve** (when eligible)
- Secondary **Return for Changes**
- Destructive **Reject** (only when relevant, with confirmation and reason)

Safeguards: confirmation for irreversible decisions, reason requirements when applicable, prevents acting on stale requests, permission-based action visibility, no selection empty state, loading/error states. On phone use request list → detail page with reachable decision actions.

---

## 16. Screen 11 — Settings form

Design a long enterprise settings form, broken into clear navigable sections:

1. School identity and contact details
2. Academic year, board and curriculum setup
3. Class/section configuration
4. Fees and receipt configuration
5. Attendance policies
6. Notifications and communication preferences
7. Regional preferences (language, date, currency, timezone)
8. Access, roles, security and permitted administrators

Display section navigation on desktop; collapsible sections or direct jumps on phone. Use inline help, required indicators, validation, examples and small explanatory descriptions.

Sticky footer/save bar with **Save Changes** and **Discard**; visible unsaved-change status, saving/loading, success, validation errors and server failure with retry. Implement **“Discard unsaved changes?”** confirmation with **Keep Editing** / **Discard Changes**. Also protect navigation away where technically supported, and differentiate unchanged from dirty fields. Provide partial permission-lock states with reason lines.

---

## 17. Component kit — all variants and states

Make a dedicated **component system sheet** showing every component in **light and dark modes**, labelled with sizes, variants, state examples and usage rules. Use consistent tokens; do not redraw subtly different buttons across screens.

### Buttons

- Primary, secondary, tertiary/ghost, outline where justified, danger, icon-only (with accessible label)
- Small, medium, large
- Default, hover, pressed, keyboard focus, loading, disabled, destructive confirmation
- Icon-leading, icon-trailing, full-width mobile

### Forms

- Text field: empty, filled, focus, helper, required, valid, error, disabled, readonly
- Phone field with +91 prefix and validation
- Six-digit OTP field, paste/autofill, invalid, expired, loading
- Select/dropdown: closed/open, searchable, empty, disabled, error
- Date picker/calendar, range and disabled-date examples
- Checkbox: unchecked, checked, indeterminate, disabled, focus
- Radio controls and groups: selected/unselected, disabled, focus
- Switch: on/off, disabled, focus, explanatory copy
- Textarea, multi-line helper and character count where relevant
- Field grouping, inline validation, required/optional and error summary patterns

### Navigation and content

- Tabs including overflow/mobile
- Breadcrumbs
- Sidebar item and count badge
- Avatar with photo/initials/fallback
- Status chips for success, pending, warning, error, inactive, locked
- Cards and stat cards with icon, label, data, context and loading
- Table header/cell/row: sort, select, hover, loading, empty, filtered-empty, error, permission-locked, pagination
- Mobile data cards
- Pagination controls
- Search box with suggestions and clear action
- Filter chips and filter drawer

### Feedback and overlays

- Drawer, dialog/modal, dropdown/popover, tooltip
- Toast: success, info, warning, error, undo where appropriate
- Inline alert banner, dismissible and persistent variants
- Confirmation modal for destructive and high-impact actions
- Stepper: upcoming, current, complete, error
- Progress bar with accessible text/value
- Skeleton loaders
- Empty state with relevant action
- Error state with retry and helpful explanation
- Locked/permission state with **reason line** and next step
- Offline/interrupted-state guidance
- Receipt preview layout

### For every component specify

- Semantic token names
- Anatomy, padding, dimensions and responsive adaptations
- Variants and states
- Keyboard and screen-reader behaviour
- Content rules and examples
- Do/don’t usage guidance
- Light and dark examples

---

## 18. Indian school and Gujarat context

- Use **₹1,24,500** (Indian digit grouping), not ₹124,500, and appropriate negative/refund formats.
- Use correct day/date combinations such as **Fri, 20 Nov 2026**.
- Academic years use **2026–27**, not calendar year alone.
- Include CBSE/GSEB school context and configurable academic policies, not hardcoded assumptions common to all boards.
- Support multiple schools under a trust, role/school permissions and school-aware switching.
- Use realistic Indian names, school names, parent/guardian formats, classes and sections.
- Ensure Gujarati label expansion and Noto Sans Gujarati support; do not fabricate translations if unverified.
- Payment modes: cash, UPI, card, bank transfer, cheque; receipt handling and concession approvals as permissions permit.
- Prefer phone lookup for cashier/reception workflows where appropriate, but avoid exposing contact information unnecessarily.
- Consider school-specific receipt formats, admission numbers and configurable terms.

---

## 19. UX and safety rules

1. **One clear primary action** per screen or workflow stage.
2. Provide visible next steps and actionable pending-work counts.
3. Never make colour the only indicator of status.
4. Preserve user work when possible; protect unsaved forms.
5. Validate inline, explain errors in plain language, preserve valid inputs after errors.
6. Confirm destructive/financial/irreversible actions and show their consequences.
7. Explain disabled/locked features with a reason rather than silently blocking them.
8. Keep permissions enforced in the product model, not merely visually hidden.
9. Provide activity/audit history for approvals, money and sensitive records.
10. Handle connection loss, stale records and uncertain payment status conservatively.
11. All loading, empty, error, retry, partial data, success and disabled states must be designed.
12. Do not use charts when a readable number or list would answer the question better.
13. For charts, display axes, units, periods and an accessible tabular alternative.
14. Don't overload nontechnical users with secondary actions; place uncommon actions in labelled menus.
15. Maintain consistent alignment, spacing and naming of actions across modules.

---

## 20. Deliverables and required output structure

Produce a complete, internally consistent design package, with **no omissions**:

### A. Foundations / design token sheet

- Campusly identity and logo concept
- Light and dark colour scales and semantic mappings
- Typography hierarchy / font stacks including Gujarati
- Spacing, radius, stroke, shadow, layering and motion scales
- Grid, breakpoints and layout dimensions
- Accessibility notes, colour contrast checks and component focus rules

### B. Complete component kit

All components in Section 17 with **every requested variant and state**. Design one consistent kit, not one kit per page.

### C. Eleven functional screens

1. Sign in and OTP
2. Principal Home
3. Trust Home
4. Students list
5. Student profile
6. Collect fees + receipt preview
7. Admissions pipeline + seat availability
8. Attendance marking
9. Substitution board
10. Approvals inbox + decision detail
11. Settings form + unsaved changes dialog

For **each screen**, show:
- Desktop **1440px light**
- Desktop **1440px dark**
- Phone **375px light**
- Phone **375px dark**
- Notes for **768px** tablet and **1920px** large desktop
- Default + relevant loading, error, empty, success, locked or modal states
- Clear navigation, interactive actions and representative Indian school sample data

Minimum principal screen set: **44 main-theme viewport designs** (11 screens × 2 themes × 2 widths), plus the full token and component sheets, with further states and flow screens as required. A single collage is not a substitute for inspectable individual designs.

### D. Interaction and behaviour specification

Document:
- Sidebar, top-bar and role-based navigation interactions
- Focus, hover, pressed, active, pending and disabled states
- Forms validation and error messages
- Confirmation, receipts, approvals, safe payment behaviour
- Responsive table-to-card changes
- Keyboard, screen-reader and motion accessibility
- Empty/loading/error/offline/permission states

### E. Production readiness and handoff

If producing editable design files, use reusable components, variants, semantic styles and shared tokens. If producing code, use token-based styles and reusable components, semantic HTML, accessible controls, real responsive layouts, and realistic but explicitly mocked sample data. Keep business logic/API requests separate from UI state and never claim simulated payments or approvals are real.

Provide a clear information architecture, design-system documentation and handoff notes so engineering can implement screens without guessing.

---

## 21. Quality bar / acceptance checklist

Before finishing, verify:

- [ ] Campusly branding is original, coherent and professional.
- [ ] All 11 screens exist and use the same design system.
- [ ] Light and dark both have complete, intentional design.
- [ ] All 11 screens have desktop and phone variants.
- [ ] Tablet and large-desktop adaptation rules are defined.
- [ ] Desktop sidebar / tablet collapse / mobile drawer work clearly.
- [ ] Important pending work is visible for each role.
- [ ] All tables adapt to phones without horizontal page scroll.
- [ ] All components show required variants and states.
- [ ] Forms and touch targets are readable and usable for older/nontechnical users.
- [ ] Gujarati font support and label expansion are accounted for.
- [ ] Money and dates use correct Indian formats and dates.
- [ ] Critical financial operations cannot be duplicated accidentally.
- [ ] Approvals and sensitive actions have clear confirmation/audit patterns.
- [ ] Error, empty, loading, locked, retry and unsaved-change states are present.
- [ ] Tokens, contrast, focus, keyboard and reduced motion have been checked.
- [ ] No random spacing, font sizes, colours or inconsistent buttons appear.
- [ ] Visual polish does not compromise workflow clarity.

## 22. Final instruction to the design agent

**Start by designing the token foundations and component kit, then the reusable app shell, then all 11 screens.** Apply the same system across every role, theme and viewport. Make real layout decisions and produce finished, production-credible visuals or implementation artefacts according to the capabilities of the tool. Do not substitute a mood board, vague suggestions or generic dashboard screenshot for the requested complete deliverables.

The benchmark is: **a cashier can collect fees confidently, a teacher can mark attendance quickly, a principal can see today's work instantly, and a trustee can compare schools without confusion.**
