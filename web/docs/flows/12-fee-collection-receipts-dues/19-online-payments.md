# 19. Online payments (orders, settlements, webhook log, settings)

Flow folder: `12-fee-collection-receipts-dues` | Brief: `0-requirements.md` (sections 3 "Online payment", 4 R12 R13, 7) | SRS: Phase 22 | Surface: client web staff app, one page with four tabs. Part of **Flow 12c**.

Role: Accountant (reads everything, resolves parked payments, changes settings), Principal (reads, changes settings), Cashier, Administrative Officer and Trustees (read orders and settlements; Trustees through the school switcher). Route `/schools/:schoolId/fees/online-payments`. Menu: Fees > Online payments (Accountant, Principal, Trust Fees group). Header figures link from 1 Fee dashboard.

## Purpose
Know every online payment: what was ordered, what the gateway confirmed, what it will pay into the bank, what needs attention, and which methods are switched on.

## Entry and exit
- Comes from: the menu, the dashboard "attention" list ("Online payments needing the Accountant").
- Goes to: 3 Receipt view, the student's Fees tab, 4 Receipts.

## Fields and content
Header figures: **Online today**, **Online this month**, **Waiting for the bank** (Pending orders), **Needs attention** (open parked events).

### Tab 1: Orders
- Filters: **From** and **To** (default the last 30 days), **Status** (All, Created, Pending, Paid, Failed, Expired), **Method**, **Search** (order number, gateway reference, child, parent mobile).
- Table: **Date and time**, **Order**, **Parent** (name, masked mobile), **Children** (names), **Method**, **Amount**, **Status** (badge), **Gateway reference**, **Receipts** (links when Paid). Opening a row shows a drawer with the lines, the timeline (created, gateway opened, confirmed, receipts made) and the webhook events of the order.
- 50 rows a page, newest first. **Export CSV**.

### Tab 2: Settlements
- One batch per settlement date (the next working day after the payments, Sundays skipped), Pending until the date is reached, then Settled.
- Table: **Settlement date**, **Orders** (count), **Amount**, **Gateway fee**, **Net to bank**, **Status**, **Bank reference** (UTR, for Settled). A row opens the orders in it.
- Locked note: "Gateway fees: UPI 0%, Card 2%, Net banking 1.5%. The school pays the fee; the parent pays exactly the fees due." (rates are simulated).
- **Export CSV**.

### Tab 3: Webhook log
- Filters: **Result** (All, Applied, Duplicate, Needs attention, Resolved, Rejected, Ignored), **From**, **To**.
- Table: **Received at**, **Event** (payment captured, payment failed), **Order**, **Amount reported**, **Payload hash** (first 12 characters), **Signature** (OK or Wrong), **Handled at**, **Result** with the reason text.
- A parked row (**Needs attention**) shows the reason ("Amount differs from the order", "Order had ended", "A fee balance changed (paid at the counter)", "Today was closed") and two buttons for the Accountant: **Apply now** (checks again and posts the payment if the reason has gone, for example after the day is reopened) and **Mark resolved** (a note is required, for example "Refunded on the gateway dashboard"). Not available for others: disabled with "Only the Accountant can resolve this."

### Tab 4: Settings
- **Accept online payments** (switch, default on).
- **Methods**: UPI, Card, Net banking, one switch each (defaults on). At least one must stay on while online payment is on: "Keep at least one method on."
- **Who pays the gateway fee**: School (the only choice). Parent is shown disabled with "Charging parents a convenience fee is not available in this release."
- Last changed by and when. **Save** and **Discard changes**. Switching off stops new orders; orders already started can still finish.
- Settings edited by the Accountant and the Principal; others read only ("Only the Accountant or the Principal can change online payment settings.").

## Rules and validation
- Resolve note required, 5 to 200 characters. **Apply now** is refused for an amount difference ("The amount differs from the order, so it cannot be applied. Refund it on the gateway and mark it resolved.").
- Applying posts the payment as the Accountant (source Gateway callback), idempotent on the payment id, writes `online_webhook_applied`.
- Orders, webhook rows and settlements are never edited or deleted; resolving only adds the resolve record.
- The Cashier sees Orders and Settlements only for reading; the Parent never sees this page.
- Export writes `online_exported`.

## States to build
Loading, Error, Empty per tab ("No online payments in this range.", "No settlements yet.", "No webhook events in this range."), Filters, Drawer, Saving, Read only banners, Phone cards, 375/768/1440/1920, Dark.

## Locked fields
Orders, Settlements and Webhook log are read only; Settings fields are disabled (with the reason) for people who cannot change them; "Parent" in who pays the fee.

## Exact copy
- Online payments
- Orders
- Settlements
- Webhook log
- Settings
- Needs attention
- Apply now
- Mark resolved
- Accept online payments
- Keep at least one method on.
- Only the Accountant can resolve this.
- No online payments in this range.
- No settlements yet.
- No webhook events in this range.

## Components
PageHeader, Tabs (button row used by the Concessions page), DataTable, Card, Badge, Select, TextField (date), Switch, Modal (resolve), Drawer pattern used by 8 Refund, Alert, Button, EmptyState, QueryState.

## Research notes
Brief sections 3, 4 R12 R13, 7. Webhook rows model the real thing: event, payload hash, signature check, handled time, result.
