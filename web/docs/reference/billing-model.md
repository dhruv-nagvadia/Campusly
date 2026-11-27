# Billing model (decided with the user on 2026-10-17; defaults marked DEFAULT can change)

Status: **BUILT on 2026-10-17** (client side with the simulated backend; confirmed by the user, "yes" to all defaults). It replaced the Trust-wide per-student plan of flow 2 (`src/domain/pricing.ts` is deleted). Code: `src/domain/billing.ts` (pure rules, 32 tests), `src/mock/{billingService.ts,handlers/billing.ts}`, `src/features/billing`, `CATALOG` in `src/mock/seed.ts`. Section 9 lists what changed. Open points are in section 10.

## 1. The model in one paragraph
The **Trust is the customer** (account holder, signs, receives invoices). The **School is the billable unit**: every school has its own plan, price, paid period, renewal date and billing status. Nothing is priced or paid when the Trust signs up. Price is asked **when the Trust adds a school** (flow 4, New school), paid in advance, and the school's year starts counting **on the day it goes Live**.

## 2. Decisions from the user (2026-10-17)
| # | Decision |
|---|---|
| B1 | Plans are student slabs, not per-student rates: **up to 500 students: ₹25,000; up to 1,000 students: ₹45,000; Enterprise: priced by student count** (custom quote). Per school, per year, GST extra. |
| B2 | **Price is per school, not per Trust.** No "maximum schools" cap; a Trust can add as many schools as it pays for. |
| B3 | **No price or payment at Trust sign-up.** The plan and payment step moves into the New school flow. |
| B4 | **One free trial per Trust** (already decided by PAN in flow 2). |
| B5 | **Advance payment when the school is created; the 12 months start on the day the school goes Live.** A **maximum time to go Live** is needed (section 4). |
| B6 | **An archived school stops being charged** (no renewal). A maximum time is needed so archiving cannot be abused (section 5). |
| B7 | **No multi-school discount for now.** Discounts come through **coupons** only. |
| B8 | Coupons are part of the model from the start. |
| B9 | Finance: follow how multi-entity SaaS vendors handle a parent with child units (section 3). |

## 3. How multi-school customers are usually billed (research summary, vendor sources, 2026-10-17)
- Billing platforms offer **consolidated** (parent pays one invoice), **split** (each child pays) and **hybrid**; the choice follows the customer's procurement and tax setup. A consolidated invoice should still show **per-child subtotals**, or the customer's finance team asks for a split anyway. Sources: [Ordway on parent-child billing](https://ordwaylabs.com/blog/parent-child-billing-account-hierarchies/), [Zenskar on hierarchical billing](https://www.zenskar.com/blog/blog-hierarchical-billing), [Flexprice on consolidated invoicing](https://flexprice.io/glossary/consolidated-invoicing), [PayPro Global on account hierarchy](https://payproglobal.com/answers/what-is-saas-account-hierarchy/).
- India GST: for a B2B SaaS sale the invoice carries the **recipient's GSTIN**; place of supply decides CGST+SGST (same state) or IGST (different states). A business in several states has **one GSTIN per state**, and invoice numbers must stay unique per GSTIN per financial year. Sources: [Ledgers.cloud on GST for SaaS](https://ledgers.cloud/in/understanding-gst-for-saas-companies-in-india), [ERPNext on GST for multiple branches](https://docs.frappe.io/erpnext/user/manual/en/gst-for-multiple-branches). Confirm with a tax adviser before launch.
- Billing start: vendors that bill at signing see disputes when the customer never goes live; others separate the **order/payment date** from the **service start date** (billing platforms model this as a subscription in a "future" state that starts later). Sources: [ACC on billing and subscription start terms](https://acc.com/resource-library/billing-and-subscription-start-terms-custom-saas-products), [Common Paper on effective date vs order date](https://help.commonpaper.com/en/articles/15059242-effective-date-vs-order-date).
- Indian school ERP vendors mostly quote **per student or per school, with a custom contract for chains**; no common public per-branch rule was found.

**Recommendation (DEFAULT): one tax invoice per school payment, billed to the Trust, with the school named on the line; plus a Trust-level Billing page that lists every school and works as the consolidated statement.** Why: schools are paid at different dates (advance at creation, renewals at different Live dates), so one invoice per payment is the only invoice that matches the money moved; the Trust still sees one place with every school; a school can carry its own GSTIN when it sits in another state. A "pay all schools due this month together" action can be added later without changing invoices.

## 4. Lifecycle of a school's subscription
States: **Trial** (first school only), **Paid, waiting to go Live**, **Active**, **Expiring** (30 days before end), **Grace** (DEFAULT 7 days, read-only), **Blocked** (data kept, export allowed, as in flow 2 screen 14), **Archived**.

1. Owner (or Full access, see question Q-pay) adds a school: Basics, School profile, Identifiers, **Plan** (slab, expected students, add-ons, coupon, price with GST), Review, **Pay**. The school is created in Setting up with status **Paid, waiting to go Live**.
2. The 12 months and the renewal date start when the school is marked **Live** (flow 4).
3. **Maximum time to go Live: DEFAULT 90 days after payment.** Reminders at day 60 and 80. At day 90 the year **starts automatically** (the school keeps its setup; the advance is not refunded). Platform support can extend once by 30 days. Reason: setup, import and training take weeks, but an open-ended wait would hold prepaid money without service and break revenue recognition.
4. Before it is Live, a school can be **cancelled with a full refund** within DEFAULT 14 days of payment; after that the 90-day rule applies.
5. **First school and the free trial (B4):** DEFAULT: the 14-day trial belongs to the Trust and runs on the **first school**, from the day that school goes Live; the Owner picks the plan when creating it but pays **before the trial ends**, not at creation. If unpaid at trial end: Grace, then Blocked. Every later school is paid at creation.
6. **Renewal:** DEFAULT manual pay with reminders at 30, 7 and 1 day before; auto-debit later when a gateway is chosen. The plan slab is re-checked against the real student count (flow 9) at renewal; a school over its slab moves to the next slab at renewal (DEFAULT; no mid-year charge).

## 5. Archive and restore (B6)
- Archive is allowed only for a closed school (already in flow 4). The paid period is **not refunded and not paused**; there is no renewal.
- **Restore** inside the paid period: free, the original end date stays (restoring does not reset or extend the year, so archive and restore cannot be used to dodge or stretch a subscription).
- **Restore** after the paid period ended: needs a new payment, and the year starts at restore.
- **Maximum archived time: DEFAULT 12 months.** After that the school's data is exported to the Trust and removed (or anonymised) under the retention rules (legal review pending, same as flow 5 Q6).

## 6. Slabs, Enterprise and student counts
- Slab is chosen from the **expected students** the Owner enters; the real count comes from flow 9 once students exist. DEFAULT: up to 10% over the slab is allowed with a notice; further over shows "Upgrade at renewal" to the Owner and the Principal.
- **Boundary:** DEFAULT: 501 students costs the 1,000-student slab (₹45,000).
- **Enterprise** (over 1,000 students): the Owner sends a request from the Plan step; the platform admin sets the price for that school in the console; the Owner then pays like any other school. Until the console exists, the demo shows "Talk to us" and a request form.
- **Add-ons** stay: message credits, bus tracking, white-label parent app, data migration and training. DEFAULT: all per school except the white-label parent app, which is per Trust. (Confirm.)
- Feature tiers (Starter, Standard, Plus) are **dropped**: **no plan-wise features**, every slab has every feature; extras are sold only as **add-ons** (confirmed 2026-10-17).
- **Plan perks (confirmed 2026-10-17):** a plan may bundle perks that are not features, for example "2,000 message credits included" on the 1,000-student plan. Perks are data on the plan (`perks: [{ key, label, quantity }]`), granted when the school's year starts, and shown on the Plan step and the invoice as a free line.
- **Everything is configurable in the platform console (confirmed 2026-10-17):** slab limits and prices, perks, add-ons and their prices, coupons, GST rate, trial length, go-live window (90 days), reminder days, grace days (7), refund window (14 days), slab tolerance (10%), max archived months (12). The app reads all of it from one **billing catalogue** (`CatalogDto`); no price or limit is written into screens or rules. Until the console exists the demo seeds the catalogue (`src/mock/seed.ts`) and the console later edits the same record (`docs/flows/_platform-console-later/`).

## 7. Coupons (B7, B8)
- A coupon has: code, type (**percent off**, **flat ₹ off**, **extra free days**), value, valid from / until, usage limit (total and per Trust), applies to (any slab, a slab, a specific add-on), first-payment-only or also renewals, active flag.
- **One coupon per payment.** Applied on the Plan step; the price shows the discount as its own line before GST. The invoice shows the coupon code.
- A coupon never makes the price negative; it cannot be combined with another; it cannot reduce Enterprise quotes unless the quote allows it.
- Coupons are created and expired in the platform console (later). Until then the demo seeds a few (for example a percent coupon, a flat coupon and an expired one) so every state can be built.

## 8. What the user may not have thought of (to decide, in order of importance)
1. **Who may pay.** DEFAULT: Owner only; Full access can add a school but the school stays "Awaiting payment" until an Owner pays.
2. **Payment failure and methods.** Gateway not chosen (SRS phase 23). The demo simulates success, failure and "pending" (UPI).
3. **GST and TDS.** 18% GST; a Trust may deduct TDS when paying; invoices need the Trust's GSTIN (flow 3 profile) and optionally a school GSTIN. Needs an accountant's check.
4. **Refunds and credit notes.** Cancellation before Live (above) and a wrong-slab correction need credit notes with their own numbers.
5. **Slab growth and abuse.** Under-stating students to stay in a lower slab; the real count check in flow 9 and the renewal re-check handle it.
6. **Console work.** Plan catalogue, coupons, Enterprise quotes, go-live extensions and refunds are console features (`docs/flows/_platform-console-later`).
7. **Flow 2 shrinks:** the Plan and Add-ons steps leave sign-up (5 steps become 3: Trust, Owner, Review) and the welcome screen no longer shows a price.

## 9. What changes in the code (after the user confirms section 8)
- **Flow 2:** remove the Plan and Add-ons steps and the trial-by-plan fields; keep one free trial per PAN; Welcome text; brief and screen docs 5 and 6 marked "moved to flow 4".
- **Catalogue and rules:** `PlanDto` becomes a slab (`maxStudents`, `price`, `enterprise`), remove `maxSchools` and `pricePerStudentYear`; new `SubscriptionDto` per school (state, paid at, live at, ends on, coupon, invoice); coupon table and rules in `src/domain/billing.ts` with tests.
- **Mock backend:** `handlers/billing.ts` (quote, validate coupon, pay, simulate failure, invoices, renewal reminders, go-live clock), `billingBlock` moves from the organization to the school.
- **Flow 4:** New school gets a Plan step and a Pay step; Review shows the price; Mark Live starts the year; school profile and Trust Home show each school's billing state; archive and restore follow section 5; the `PLAN_LIMIT` rule is removed.
- **Billing page** (`/trust/billing`, menu "Subscription and billing"): schools with state, end date and Pay now or Renew; invoices list. This also answers PROJECT_STATE open question 2 (no pay screen).

## 10. Built: result and open points (2026-10-17)
**Done:** every item of section 9. Flow 2 has 3 steps; flow 4 has the Plan step, Review and pay, Billing page, Pay page, school profile and Trust Home subscription cards, Mark Live payment item, archive and restore rules; the catalogue (slabs, prices, perks, add-ons, coupons, GST, trial days, go-live days, grace, refund window, slab tolerance, max archived months) is read from one place (`GET /billing/catalog`), so the platform console can edit it later with no screen change.

**Subscription states** (derived from dates, never stored): Awaiting payment, Awaiting price (Enterprise), Free trial, Paid not Live yet, Active, Renew soon, Grace (read-only), Blocked, Archived. Defined in `billingState` in `src/domain/billing.ts`.

**Still open (told to the user):**
1. **White-label parent app** is a per-Trust add-on; the plan picker hides Trust-scope add-ons until a Trust-level purchase exists.
2. **UPI "pending"** is not built; the demo outcome is success or failed.
3. **Enterprise price** is set by support (`quotedPrice`) and is not editable in any screen yet; the console will own it, with go-live extension, refunds and coupons.
4. **No scheduled jobs in the demo:** reminders (30, 7, 1 days), the go-live deadline, archived data removal after the maximum months and slab re-check at renewal are derived when read. No reminder messages are sent.
5. **Accountant check:** GST invoice layout, credit notes, TDS on the Trust's payment. **Legal review:** maximum archived time and data removal.
6. A coupon typed at New school is dropped when the payment then fails; the Owner types it again on Pay.
