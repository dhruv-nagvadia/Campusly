# 17. Pay (order, simulated gateway, result)

Flow folder: `12-fee-collection-receipts-dues` | Brief: `0-requirements.md` (sections 3 "Online payment", 4 R12, 7, 9) | SRS: Phase 22 | Surface: client web, Parent workspace (the order page) plus one public **test gateway** page. Part of **Flow 12c**.

Role: Parent (order page, signed in, route `/parent/pay/:orderId`). The gateway page `/gateway/:token` is open to anyone with the link, like a real hosted gateway page; it is marked "Test gateway".

## Purpose
Turn the ticked lines into an order, send the parent to the (simulated) gateway, and show what happened: Paid with receipts, Failed, or Pending.

## Entry and exit
- Comes from: 16 Pay, 16 "Check status", the gateway page (return).
- Goes to: the gateway page, 18 receipts (after Paid), 16 (Try again, Back).

## Fields and content
### Order page (one page, three looks by order status)
- **Created**: summary of the order (child, line, amount; the total), **order number**, "Valid for 30 minutes" with the time it ends, **Pay with** radio list of the methods the school switched on (UPI, Card, Net banking; default the first), the line "You pay exactly Rs <total>. The school pays the gateway fee.", buttons **Pay Rs <total>** and **Back** (and **Cancel this order**).
- **Pending** (after the gateway page was opened but not finished, or the bank did not answer): "We have not heard from the bank yet. Your money is safe. Do not pay again." with **Check status** and **Open payment page again**.
- **Paid**: a tick, "Payment received. Rs <total> paid." the gateway reference, the date and time, **receipts made** (one line per child: receipt number, child, amount, link to 18/receipt view) and a note "A message was sent to <masked mobile>."
- **Failed**: "The payment did not go through. No money was taken." with the reason (for example "Declined by the bank") and **Try again** (makes a new order on the same lines when balances still match).
- **Expired**: "This order has ended. Please start again from Fees."

### Test gateway page (`/gateway/:token`)
- A plain page headed **Test gateway** with the red-flag line "This is a test page. No money moves." Shows merchant (school name), order number, amount, the method the parent picked.
- Method fields: UPI shows a **UPI id** box (checked like the counter: name@bank), Card shows nothing (no card details are ever asked or stored), Net banking shows a **Bank** select (SBI, HDFC Bank, ICICI Bank, Axis Bank, Other).
- Buttons: **Pay successfully** (outcome Paid), **Decline the payment** (outcome Failed), **Close without paying** (stays Pending, returns to the order page).
- **Test options** (a closed section): **Pay, but delay the confirmation** (the gateway has the money but the confirmation to Campusly does not arrive; the parent's Check status settles it), **Send the confirmation twice**, **Confirm a different amount** (Rs 1 less than the order), **Confirm with a wrong signature**.
- After any outcome the page shows "Taking you back to the school..." and returns to the order page after a short pause (a link as well).

## Rules and validation
- **Order** (`POST /parent/orders`): lines are checked like the counter (balance snapshot, not above the balance, one academic year, account active). Credit is never used online. Total at least Rs 1 and under Rs 10,00,000 per order. When today is a **Closed** day (12a R11) the order is refused: "Today is closed. Please try again tomorrow or pay at the school counter."
- **One open order per child set**: a second order for a line that is already in a Created or Pending order of this family is refused: "A payment for these fees is already waiting. Check its status first." (stops a double click and double tabs).
- **Order status**: Created (made), Pending (gateway page opened), Paid, Failed, Expired (30 minutes without a result, or cancelled by the parent). A sweep at read time moves old Created and Pending orders to Expired unless the gateway state is paid.
- **Callback rules (R12)**: the confirmation is a *webhook*; it is accepted only with a correct signature. It is **idempotent on the payment id**: the same payment id again changes nothing and logs "Duplicate". On a Paid confirmation: if the amount differs from the order, or the order is Expired, or any line balance is no longer equal to the snapshot (cashier collected meanwhile), or today has been closed, **nothing is applied**: the event is parked in the webhook log as "Needs attention" for the Accountant (19). Otherwise the payment is posted (source `Gateway callback`, or `Parent web` when the parent's Check status settled it), one receipt per child and account (mode Online, reference = gateway payment id), the order becomes Paid and the parent gets an SMS and a message.
- **Failed** confirmation: order becomes Failed with the reason; parent gets "Your payment of Rs x could not be completed. No money was taken."
- **Check status** asks the gateway (`POST /parent/orders/:id/check`): paid and not yet confirmed -> applies the payment exactly as a webhook would (same checks, same parking); failed -> Failed; still waiting -> stays Pending.
- Over-payment cannot happen online: the lines are paid in full or the payment is parked.
- No card data is stored anywhere; only method, gateway reference and (for UPI) the masked id `ab****@bank` are kept.
- Every order change, webhook and parking writes `logEvent` (R13): `online_order_created`, `online_payment_paid`, `online_payment_failed`, `online_webhook_parked`.

## States to build
Order page: Loading, Error, Created, Pending, Paid, Failed, Expired, not found. Gateway page: Loading, Invalid link ("This payment link is not valid."), each outcome, already finished ("This payment is already finished."). Phone, Dark, 375/768/1440/1920.

## Locked fields
Order lines and amount (read only). The method list shows only methods the school switched on, others are hidden.

## Exact copy
- Pay with
- You pay exactly Rs <total>. The school pays the gateway fee.
- Payment received.
- We have not heard from the bank yet. Your money is safe. Do not pay again.
- The payment did not go through. No money was taken.
- This order has ended. Please start again from Fees.
- A payment for these fees is already waiting. Check its status first.
- Test gateway
- This is a test page. No money moves.
- Pay successfully
- Decline the payment
- Close without paying
- This payment link is not valid.

## Components
PageHeader, Card, Button, ButtonLink, Alert, Badge, TextField, Select, radio group (plain labelled inputs), Skeleton, QueryState. The gateway page uses `PublicShell`.

## Research notes
Brief sections 3, 4 R12, 9 (duplicate callback, callback for a cancelled order, gateway timeout, parent pays while the cashier collects). Auto-refund is not built.
