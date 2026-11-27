# Flow 12: Fee collection, receipts, dues and online payment: requirements brief

Written 2026-10-18. Sources: SRS Phases 19 (Fee collection and receipts), 20 (Dues, fines and reminders) and 22 (Online payment and parent fees) as named in `docs/flows/README.md` (the SRS artifact is truncated when read by a tool, so the text of these phases could not be re-read: the rules below come from the Flow 11 brief and code as built, `docs/reference/release8-feature-map.md` section 7, `docs/reference/roles-and-approvals.md`, the Flow 10 registration-fee receipts, and Indian rules named in section 8). **Status: brief only. Nothing is built. Questions in section 13 wait for the user.**

Naming: money comes in as a **receipt** (one document, one number). A receipt has **lines** (one per fee item it pays). "Billing" still means what Campusly charges a Trust (`src/features/billing`); never reuse it. Code goes in `src/features/fees` (staff) and `src/features/parentFees` (parent pages), rules in `src/domain/collection.ts`.

## 1. Purpose and roles
Take money against the fee items that Flow 11 created, issue a numbered receipt, keep the student's ledger true, show who owes what, charge a late fine by rule, remind, and let a parent pay online. Every sensitive step (cancel a receipt, refund, waive a fine, raise an ad-hoc charge) goes through the approvals engine built in Flow 11.

| Role (our key) | Can do |
|---|---|
| Cashier (`cashier`) | Counter: find a student, collect cash, UPI, card, cheque, bank transfer; print or share a receipt; record a cheque; close the day; request cancel (cannot approve); see defaulters and send demand notices |
| Accountant (`accountant`) | Everything the Cashier does, plus receipts of every cashier, cheque clearing and bounce, reopen a day, ad-hoc charges, request refund and fine waiver, fine and reminder settings, online payment settlements and webhook log, ledger of any student |
| Administrative Officer | Reads a child's ledger (fee dues); cannot collect |
| Principal | Approves cancel, waiver and ad-hoc charge within the matrix limit; reads the dashboard and defaulters; cannot collect |
| Trustee, level Owner / Approver | Approves refunds and above-limit requests; reads dashboard and defaulters |
| Trustee, Full access / View only | Reads the dashboard, defaulters and receipts |
| Parent | Phase 22: sees dues of own children, pays (UPI, card, net banking in the simulated gateway), downloads receipts |
| Student | Nothing (no fees in the Student app) |
| System | Receipt numbers, allocation of a payment to items, credit, late fine on the due date plus grace, reminders (written to the outbox), gateway callback handling, day lock |

## 2. Upstream (must exist)
| Need | From | Flow | Built? |
|---|---|---|---|
| Fee items per student (amount, concession, paid, due, source, head, instalment) | 11 | 11 | yes: `FeeItemRecord`, `totalsOf`, `creditOf`, `unpaidFor` |
| Credit kept per student | 11 | 11 | yes: `FeeCreditRecord` (reasons: stopped service, lowered instalment, admission advance) |
| Fee heads with receiving account and refundable flag; system heads Late fine, Cheque bounce charge, Opening balance | 11 | 11 | yes |
| Receiving accounts (main takes the school prefix from School settings; others carry their own prefix and a `lastNo`) | 11, 4 | 11, 4 | yes: `FeeAccountRecord.lastNo`, school `receiptPrefix` and `receiptStart` |
| Approvals engine, matrix rows for cancel, refund, waiver, ad-hoc charge, OTP above limit, inbox, delegation | 11 | 11 | yes (rows exist, no screen raises them yet) |
| Registration and admission fee receipts REG/YY/NNNN, admission advance stored as paid on the Admission fee item | 10 | 10 | yes: kept as they are; Flow 12 receipts use the school series |
| Students, families, guardians (parent mobile for links and notices), class and division | 9 | 9 | yes |
| Outbox, `logEvent`, OTP | 1 | 1 | yes |
| Parent app, Management app, real payment gateway | apps | later | no: Parent **web** pages in 12c; the gateway is simulated |

## 3. Data collected
Money is in **paise**; screens show whole rupees (Rs / the app's `formatPaise`). A receipt never shows paise unless a fine or concession makes one (they do not: all amounts are whole rupees).

### Receipt (per school and receiving account)
number (account prefix, or the school prefix for the main account, plus year and a running number, never reused: `BOP/26/000123`), school, student, year, date and time, collected by (person), counter (cashier name), **lines** (fee item id, head, instalment label, amount paid), total, **mode** (Cash, UPI, Card, Cheque, Bank transfer, Online), reference (UPI id or transaction id, card last 4, bank reference), cheque id where the mode is Cheque, remark (up to 200), **status** (Valid, Cancel requested, Cancelled, Cheque bounced), cancel record (requested by, reason, request number, decided by and on), credit used (paise taken from the student's credit), balance after, printed or shared flag. **One receipt per receiving account**: a payment that covers heads of two accounts makes two receipts under one **payment id** (BR-17 receiving account per head). Never edited or deleted (BR-14-09 style).

### Payment (the act of paying)
payment id, student, total, mode, reference, receipts made, collected by, source (Counter, Parent web, Gateway callback), idempotency key (a gateway callback or a double click never makes two payments).

### Allocation (how an amount is spread)
Default order: **opening balance first** (BR-17-10), then by due date, then by instalment, then head order of the structure. Collector can instead choose "Collect up to instalment N" (all lines of instalments up to N), or tick lines, or type an amount (spread in the default order, a part payment of a line is allowed; the line stays open with a smaller balance). A fine is collected first inside its instalment. Credit is offered as "Use credit Rs X" (on by default). Overpayment is refused at the counter (Collect no more than the dues) and cannot happen online.

### Cheque
student, receipt id, cheque number (6 digits), bank, cheque date (not more than 3 months old, post-dated cheques refused), amount, status **Received, Deposited, Cleared, Bounced**, deposit date, cleared date, bounce reason and charge. A cheque receipt counts as paid when received and is **flagged** until cleared; a bounce sets the receipt to Cheque bounced, reopens the lines as unpaid and adds the **Cheque bounce charge** head item (amount from the settings, default Rs 500, can be waived with approval).

### Day close (per school, per cashier or whole counter)
date, totals by mode (system), cash counted by the cashier, difference, remark (required when there is a difference), closed by and at, status **Open, Closed**, reopened by (Accountant, reason). A closed day refuses new receipts dated that day and cancellations of that day's receipts (cancel moves to the next open day with a note). Reopen needs the Accountant and logs an event.

### Ad-hoc charge (a new due outside the structure)
student, head (type Ad-hoc), amount, reason (10 to 200 characters), due date, raised by, request number. Types the school uses: certificate, duplicate ID card, library fine, damage, trip. Always needs approval: the matrix row `adhoc_charge` has one band, the Principal, with a code (OTP) above Rs 10,000; the Accountant raises it and the Principal approves (the maker never approves; a Principal who is the maker goes to a Trustee). Creates a fee item with source `adhoc`.

### Refund
student, receipt or credit, amount (not above what was paid on a **refundable** head, or the credit held), reason, mode (cash, bank transfer, cheque), bank details of the parent for a transfer (account holder, account number, IFSC: stored masked), request number (always Trustee, OTP above the limit), status Requested, Approved, Paid, Rejected, paid on and by. A refund reduces the paid amount of the item (the receipt line shows Refunded) and writes an entry; it never edits a receipt.

### Late fine rule (per school) and fine
Rule: switch, type **Flat per instalment** or **Per day** or **Per month**, amount (whole rupees), grace days (default 10), cap (a maximum Rs per item, optional), applies to heads (compulsory only by default), starts from year. Fine items use the system head **Late fine** with source `fine` (new source value), one per overdue instalment per student, **recalculated daily** by a read-time job in the mock; a fine on a fine is never charged. Waiver: request (default Principal up to Rs 2,000, Trustee above; OTP above Rs 5,000) that sets the fine's concession to its full or part amount.

### Reminder schedule (per school)
steps: days before due (−3), on due date (0), after due (+3, +7, +15, +30), channel order **App, WhatsApp, SMS** (the mock writes the outbox only), switch per step, quiet hours (default none). A **sent reminders log** keeps date, student, channel, step, status. Demand notice: manual, one letter per student (PDF), logged.

### Online payment (Phase 22, simulated gateway)
Order (id, payment id, amount, parent, children, method, status **Created, Pending, Paid, Failed, Expired**, gateway reference), webhook log (event, payload hash, signature ok, handled at, result), settlement batch (date, orders, amount, fee, net, status), gateway settings (switch per method, convenience fee payer: School, default). The mock gateway is a page that returns Paid, Failed or Pending on demand so every state is testable.

## 4. Statuses and rules
- **R1** A receipt number is issued once, in order per account and year, with no gaps in the mock (BR-17-09). A cancelled receipt keeps its number and is shown struck through.
- **R2** Collecting needs the `canCollect` permission (Cashier, Accountant, and a school's Owner-level override is not given). The Principal, Administrative Officer and Trustees never collect.
- **R3** A line can only be paid up to its balance. The total of a receipt is at least Rs 1.
- **R4** Cash: at or above Rs 2,00,000 received from one payer in a day is refused (Income Tax Act s.269ST). UPI, card, cheque, transfer have no limit.
- **R5** A student whose class has **no approved structure** shows "No approved structure" and has nothing to collect (the opening balance and ad-hoc items can still be collected).
- **R6** Paying an item changes its `paid`; a receipt is the only way `paid` goes up, and a cancel or refund the only way it goes down (an entry per change). A Flow 11 recalculation never touches paid money.
- **R7** Cancelling a receipt needs approval (matrix: Principal). Until decided the receipt shows "Cancel requested" and its money still counts. On approval the lines reopen, credit used returns to the student, the number stays. A cheque or online receipt cannot be cancelled: use bounce or refund.
- **R8** Refund only on a refundable head or from credit, always Trustee, OTP above the limit; the maker never approves.
- **R9** A fine starts the day after due date plus grace and stops growing at the cap; paying the original line does not erase a fine already issued; waiving needs approval.
- **R10** A concession granted or ended after a receipt changes only the unpaid balance (Flow 11 rule); the difference becomes credit.
- **R11** Closed year: no collection or charges; receipts remain readable. A day that is Closed refuses receipts.
- **R12** Gateway callbacks are idempotent on the payment id; an amount that differs from the order is parked in a log and needs the Accountant, never auto-applied.
- **R13** Every create, cancel request, approval effect, refund, waiver, cheque change, day close, reopen, reminder run and gateway event writes `logEvent`.

## 5. Downstream
| Consumer | Uses | Flow / phase |
|---|---|---|
| Student Fees tab and the Students list dues column | Paid, balance, receipts, fines, ledger tab | 9, 11 (extend) |
| Home tiles | Cashier "Collected today by mode", Accountant "fees today, cancel requests", Principal and Trustee "Collected this year, overdue" | 3, 10, 11 (extend) |
| TC and no-dues check | Student balance and open fines | 16 |
| Reports, Tally, GST returns | Receipts by account, day book, defaulters, refund and waiver registers | P61 to P64, 17+ |
| Parent app and Management app | Dues, pay, receipts; collection by branch and mode, overdue, defaulters | apps |
| Accounts module | Voucher per receipt per account | 17+ |

## 6. Documents
Receipt (printable page, A5, with school name and logo, address, receipt number, date, student, class, admission number, lines by head and instalment, mode and reference, total in words, collected by, QR that opens a verification page, "Computer generated receipt" line). Demand notice (letter). Day-close sheet. Refund voucher. All are print pages of the app; PDF files are not generated in the mock.

## 7. Notifications (outbox only in the mock; DLT templates needed before real sending)
Receipt issued (parent: link and amount), cancel decided (maker, parent), cheque bounced (parent, Accountant), refund paid (parent), fine added (parent), reminders per schedule (parent), demand notice (parent), online payment success or failure (parent), day closed with a difference (Accountant, Principal), webhook amount mismatch (Accountant).

## 8. Legal and compliance (India)
- School fees are exempt from GST (educational services), but charges outside education (a trip, a uniform sold) may not be: **accountant review, not in this release** (as in Flow 11).
- Cash receipts: s.269ST limit (R4); a cheque bounce is a negotiable-instruments matter (Section 138): the app records the bounce and charge, legal steps stay outside.
- Receipts are the proof for parents' tax claims (s.80C tuition fee deduction): the receipt must show the tuition head separately and the child's name and class.
- RTE children owe nothing: their dues are zero because the concession is 100 percent (Flow 11); the counter shows "RTE: nothing to collect".
- Gujarat FRC: a late fine and a convenience fee are not part of the FRC fee; the app keeps them as separate heads so they are never counted in the structure total.
- Payment gateway: RBI payment aggregator rules and PCI-DSS are the provider's concern; **no card number is ever stored by the app**. Parent mobile numbers in links and notices follow DPDP consent (Flow 1 parent consent).
- Receipt retention: kept for at least 8 years (books of account); never deleted.

## 9. Edge cases
Part payment of a line; payment above dues (refused, offered as "Advance" is not built); two cashiers collecting for one student at once (the second sees the new balance and is asked to refresh, a stale line is refused); sibling payment in one go (one payment, one receipt per child, shared payment id and a joint print); a head with a different receiving account (two receipts); credit larger than the dues (the balance after is zero, credit left over stays); cheque dated in the future (refused); cheque bounce after the day was closed (the bounce is recorded on the open day); cancel of a receipt that used credit (credit returns); cancel of the only receipt for an RTE-adjusted line; cancel request while a refund is pending on the same receipt (blocked); fine on an item paid late the same day; fine cap reached; waived fine and later cap; structure revised after fines were issued (fines recalculate on unpaid items only); service stopped (credit exists and is offered at the counter); student who left (balance shown, collection allowed, "Left school" banner); student of an Upcoming year (collection allowed only for the admission fee and opening balance); duplicate online callback; callback for a cancelled order; gateway timeout (order stays Pending, a status check settles it); parent pays while the cashier is collecting (second payment sees the new balance and is refused as Over-payment, auto-refund is **not built**, the Accountant refunds); year closed with balances (carried by Flow 16 as opening dues).

## 10. Decisions
Carry-over: maker never approves; approvals follow the matrix; one receipt per receiving account; whole rupees; opening balance first; no card data stored.

User answers 2026-10-18:
1. **Q1 Scope: split** into 12a (screens 1 to 10), 12b (11 to 15), 12c (16 to 19), built in that order.
2. **Q2 Parent side: yes**, parent web Fees, Pay and Receipts with a simulated gateway, in 12c.
3. **Q4 Late fine: automatic by rule**, switched off for each school until the Principal turns it on (default Rs 100 per month overdue after 10 grace days, cap Rs 1,000 per item, compulsory heads only). Waiver needs approval.
4. **Q5 Cash handling: yes**, Day close and cheque deposit, clearing and bounce are in 12a.

5. **Defaults accepted (user, 2026-10-18)** for Q3 (part payment allowed; allocation order opening balance, due date, instalment, head order; "Collect up to instalment" and tick lines as other ways), Q6 (one receipt series per receiving account and year; the main account uses the school prefix), Q7 (refund only on refundable heads and credit, always a Trustee, paid in cash, transfer or cheque), Q8 (an amount above the dues is refused, never kept as advance), Q9 (reminder steps −3, 0, +3, +7, +15, +30, channels App then WhatsApp then SMS, outbox only), Q10 (one payment for several children of a family, one receipt per child, shared print).

Screen docs for 12a (screens 1 to 10) were written on 2026-10-18, and 12a was built on the user's go-ahead (see section 10b). The 12b screen docs (11 to 15) were written and built the same day (section 10c). The 12c screen docs (16 to 19) were written and built on 2026-10-19 (section 10d).

Working rules I added while writing the 12a screen docs (flagged so they are not silent): (a) the counter is **per school**; a Trust user opens it through the school switcher like every fee screen; (b) the **Cashier** sees receipts and cheques they made themselves plus a "Whole counter" switch off by default; the Accountant always sees all; (c) a payment is posted at the **current time**; a back-dated receipt is not allowed (the receipt date is always today), which keeps Day close simple; (d) the **cash limit** check adds cash taken from the same family on the same day across receipts; (e) "Use credit" is on by default and never exceeds the dues; (f) a receipt of Rs 0 (credit covers everything) is allowed and shown as "Paid from credit"; (g) a cheque receipt carries the status "Cheque pending" (a badge) until cleared; (h) **cancel** and **refund** are requests that only a maker with `canCollect` or Accountant raises, never the approver; (i) every ad-hoc charge needs the matrix approval, there is no free zone (the matrix row has one band: Principal, code above Rs 10,000); (j) the ledger shows entries newest first and never changes an old entry; (k) screen 3 is also the print page (`@media print` styles, A5), there is no PDF file in the mock.

## 10b. As built, Flow 12a (2026-10-18)
Built after the user's go-ahead: domain rules (`src/domain/collection.ts`), tables and seed (`src/mock/collectionSeed.ts`, DB_VERSION 18), services (`collectionService.ts`), handlers (`handlers/collection.ts`, `handlers/collectionMore.ts`), endpoints (`src/api/endpoints/collection.ts`), pages in `src/features/fees/` (screens 1 to 10 plus the public receipt check). Facts from the code that the screen docs do not say:
- **Main account prefix** is the school's receipt prefix (demo `SCH-BOP`, so `SCH-BOP/26/000048`); the other demo series are CAN and TRN. Numbers are `<prefix>/<yy>/<6 digits>`.
- **Refund leaves the item balance unchanged.** The money goes out by the refund payment; the receipt line keeps a `refunded` amount, the ledger shows a Refund entry with effect 0 on the balance, and the fee item `paid` is not lowered. (The earlier data dictionary row said the item paid is lowered: corrected.)
- **Ad-hoc charge** becomes a fee item with source `charge` and the head's label, counted in the fee plan totals and shown in an "Other charges" card on the Fees tab; pending charge and refund requests show as chips.
- **Seed:** about 47 receipts spread over the last 9 days (some today), two cheques per state, closed days with one short, a few open requests. While seeding, `logEvent` and `sendMessage` do nothing (`seedState.building`) because they read the live database.
- **Public receipt check:** `GET /public/receipts/check?no=` returns only number, school, amount, date and status (no child name); the page is `/receipt-check?no=<no>`; Cancelled and Cheque bounced receipts say so.
- **Search** bills a student on demand (`ensureBilled`) so "Due now" is never wrongly zero.
- **Known gaps (not defects of the rules):** no "Yours" marker on dashboard Latest receipts; the Receipts CSV reference and remark and the export event were added in 12b; the Collected by filter is also shown to the Principal; the Whole counter switch is not remembered; (fixed in 12b: Trust Fee dashboard page and Home counter card); Dark theme not browser-checked.

## 10c. As built, Flow 12b (2026-10-18)
Built after the user's go-ahead ("fix all this cap and start next part of the flow 12"), screen docs 11 to 15 first. Domain rules `src/domain/dues.ts`; tables `fineRules`, `reminderSchedules`, `reminderLog` and fee item source `fine` (DB_VERSION 19); services `src/mock/lateFineService.ts` (the fine) and `src/mock/duesService.ts` (overdue, reminders, notices, waiver effect); handlers `src/mock/handlers/dues.ts`; endpoints `src/api/endpoints/dues.ts`. Decisions made while building (flagged, partner questions #46 and #47):
- **The fine is charged when a screen reads a child**, not by a clock: `ensureBilled` (used by every fee screen) calls `applyFinesFor`, and the defaulters list calls `applyFinesSchool`. Nothing happens while the school's rule is off or was never saved.
- **One fine item per child per instalment** (source `fine`, head Late fine, same instalment and due date, so it is paid first inside its instalment). Only **compulsory structure fees** carry a fine: not opening balances, one-time fees, optional services or ad-hoc charges, and never a fine on a fine. The fine grows with the days (rule in `fineAmount`), stops at the cap, never shrinks, and stops growing once the compulsory fees of that instalment are paid. `Fines start from` (default the first day of the year) keeps old dues from being fined when the rule is switched on.
- **Switch:** only the Principal turns the fine on or off; the Accountant and the Principal change amounts, grace, cap and the reminder steps.
- **Waiver** (`fine_waiver`, now live): the Accountant raises it from the Fees tab; Principal up to Rs 2,000, Trustee above, code above Rs 5,000. Approval raises the fine's concession (never above what is still due) and writes a Waiver ledger entry. A paid fine cannot be waived.
- **Reminders** are sent by a manual run ("Send due reminders now") or by hand from the defaulters list; there is no clock. A step is sent once per child and due date; a missed step is not sent late when a later one has been reached. The App channel needs a Parent app sign-in that the mock does not have, so WhatsApp is used, then SMS. Quiet hours are not built. Steps are fixed (-3, 0, 3, 7, 15, 30); only their switches change.
- **Demand notice:** at most 50 children per print; printing logs one Notice entry per child. Export of defaulters and reminders writes events `defaulters_exported` and `reminders_exported` (`POST /fees/exports`).
- **Seed:** the fine rule is off for every school (as agreed); a few reminders, a skipped reminder and a printed notice are in the log of Demo School Bopal.
- **Trust access fixed with 12b:** the Trust menu "Fee dashboard" opens `/trust/fees/collection` (a card per school with figures and links); Home shows a "Today at the counter" card to the Cashier and the Accountant; the Receipts CSV now has Reference and Remark and the export writes `receipts_exported`.
- **Not built:** reminders by a real schedule (clock), Parent app channel, quiet hours, online payments (12c), Defaulters column on the Students list.

## 10d. As built, Flow 12c (2026-10-19)
Built on the user's "ok start on 12c", screen docs 16 to 19 first. Domain rules `src/domain/onlinePay.ts`; tables `gatewayOrders`, `webhookLog`, `gatewaySettings` (DB_VERSION 20); services `src/mock/onlineService.ts`; handlers `src/mock/handlers/online.ts`; seed `src/mock/onlineSeed.ts`; contract `src/api/dto/online.ts`, `src/api/endpoints/online.ts`; tests `src/mock/online.test.ts`. Decisions made while building (flagged, partner questions #48 to #52):
- **A parent signs in** to the Parent workspace (no token links). The children are every child of the family whose guardian has the signed-in mobile, in the workspace's school; the login's own child comes first. Demo: Nirav Sharma (9825070001) is given two real children (Aarav and a sibling) of Demo School Bopal with nothing paid.
- **Whole lines in the school's order.** The parent ticks lines; ticking one ticks all lines above it; there is no part amount online. The server refuses a pick that skips a line (`ORDER_SEQUENCE`), a stale balance (`STALE_BALANCE`), a line already in a live order of the school (`ORDER_WAITING`), a closed day (`DAY_CLOSED`) and online off (`ONLINE_OFF`). Credit is never used online.
- **Order life:** Created, then Pending when the parent opens the test gateway page, then Paid, Failed or Expired (30 minutes without a result, or cancelled by the parent). Money the gateway holds keeps the order open.
- **The gateway is a public page** `/gateway/:token` with the buttons Pay successfully, Decline, Close without paying and four test options (delayed confirmation, confirmation twice, a different amount, a wrong signature). It sends a signed confirmation to `POST /gateway/callback`; the signature is checked.
- **R12 as built:** the confirmation is idempotent on the gateway payment id (the payment key is `gw:<payment id>`); a wrong signature is Rejected and changes nothing; an amount that differs, an order that had ended, a balance that changed (paid at the counter meanwhile) or a closed day **parks** the event ("Needs attention"). The parent is told "do not pay again"; the Accountant is messaged. The Accountant can **Apply now** (re-checks; works once the reason has gone, for example after the day is reopened) or **Mark resolved** with a note (after refunding on the gateway). Nothing is refunded automatically.
- **Check status** by the parent asks the gateway; a delayed payment is then applied as source Parent web.
- **Receipts** of an online payment: mode Online, reference the gateway payment id, collected by "Online payment"; a cancel or refund works through the 12a refund steps (a cancel is blocked as for cheques).
- **Gateway fee and settlement:** the school pays the fee (UPI 0%, Card 2%, Net banking 1.5%, simulated); a settlement batch per next working day (Sundays skipped), Pending until that date, then Settled with a bank reference. Batches are worked out when read.
- **Settings:** accept online payments and each method can be switched by the Accountant and the Principal; "Parent pays the fee" is shown disabled.
- **Not built:** auto-refund, charging parents a convenience fee, part payment online, a real clock for ending orders, a real gateway.

## 11. Screens (proposed; docs are written after the questions are answered)
Screen numbers restart at 1. **12a Counter and receipts:** 1 Fee dashboard, 2 Collect fees, 3 Receipt view and print, 4 Receipts list, 5 Cheques, 6 Day close, 7 Cancel receipt request (modal), 8 Refund request (drawer), 9 Ad-hoc charge (drawer), 10 Student ledger (a tab on the student Fees tab). **12b Dues:** 11 Defaulters, 12 Demand notice (print), 13 Late fine and reminders settings, 14 Waive fine (modal), 15 Reminders log. **12c Online and parent:** 16 Parent Fees (per child), 17 Pay (mock gateway), 18 Parent receipts, 19 Online payments (settlements, orders, webhook log, gateway settings).
Menu changes at build: Cashier "Collect fees", "Receipts", "Defaulters" switch from `/planned/12`; Accountant Fees group gains the same items plus "Cheques", "Day close", "Online payments", "Fine and reminders"; Principal and Trustee gain "Collection" (dashboard) read only; Parent "Fees" switches from `/planned/12`.

## 12. API contract (proposed, school scoped, all under `/schools/:id/fees`)
`GET /collection/dashboard`; `GET /collection/students?q=` (search with dues); `GET /collection/students/:sid` (items, fines, credit, receipts, can); `POST /collection/preview` (allocation of an amount or selection, shows receipts to be made); `POST /collection/pay` (idempotency key, mode, reference, lines or upTo or amount, useCredit, remark → payment and receipts); `GET /receipts` (filters date, series, mode, status, student) and `GET /receipts/:rid`; `POST /receipts/:rid/cancel` (creates a request); `GET /cheques`, `PUT /cheques/:cid/deposit`, `/clear`, `/bounce`; `GET/POST /day-close` and `POST /day-close/:date/reopen`; `POST /charges` (ad-hoc, creates a request above the limit) ; `POST /refunds`; `GET /defaulters` and `POST /defaulters/notice`; `GET/PUT /fine-rule`; `POST /fines/:fid/waive`; `GET/PUT /reminder-schedule` and `GET /reminders`; Parent: `GET /parent/fees`, `POST /parent/orders`, `POST /gateway/callback`, `GET /parent/receipts`. Errors reuse the Flow 11 codes plus `OVER_PAYMENT`, `STALE_BALANCE`, `DAY_CLOSED`, `CASH_LIMIT`, `NO_STRUCTURE`, `YEAR_CLOSED`, `DUPLICATE_PAYMENT`.

## 13. Questions for the user (each has a default; answered items are added under section 10)
- **Q1 Scope.** The flow is large (about 19 screens). Split into **12a Counter and receipts** (screens 1 to 10, the approval actions), **12b Dues** (defaulters, late fine, reminders), **12c Online and parent pages**? Default and recommendation: split, in that order.
- **Q2 Parent side.** The Parent has a web workspace already (menu "Fees" waits on this flow). Build Parent Fees, Pay (with a simulated gateway) and Receipts in 12c, or keep Flow 12 staff-only and leave every parent screen to the Parent app? Default: build the parent web pages in 12c.
- **Q3 Part payment and allocation.** Allow a part payment of a line, and spread any amount in the order opening balance, due date, instalment? Default: yes, with "Collect up to instalment" and tick lines as other ways.
- **Q4 Late fine.** Charged automatically by a school rule (default **Rs 100 per month overdue after 10 grace days, capped at Rs 1,000 per item**, compulsory heads only), or only added by hand? Default: automatic by rule, switch off by default for each school until the Principal turns it on.
- **Q5 Cash handling.** Include **Day close** (cash count, lock) and **cheque deposit and clearing** in 12a? Default: yes.
- **Q6 Receipt numbers.** One series per receiving account and year with the school prefix for the main account (`BOP/26/000123`). Confirm, or share one series per school across accounts? Default: as written.
- **Q7 Refund.** Refund only refundable heads and credit, always a Trustee, paid in cash, transfer or cheque. Confirm. Default: as written.
- **Q8 Advance payment.** A parent pays more than the dues. Refuse and refund later (default), or keep as credit for the next year?
- **Q9 Reminders.** Default steps −3, 0, +3, +7, +15, +30 days, App then WhatsApp then SMS, written to the outbox only. Confirm.
- **Q10 Sibling payment.** One payment for several children of a family at the counter, one receipt per child with a shared print. Default: yes.
