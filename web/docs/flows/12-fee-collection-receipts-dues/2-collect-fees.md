# 2. Collect fees (counter)

Flow folder: `12-fee-collection-receipts-dues` | Brief: `0-requirements.md` (sections 3, 4, 9, Q3, Q6, Q10) | SRS: Phase 19 | Surface: client web staff app, one page with a side summary. Part of **Flow 12a**.

Role: Cashier and Accountant. Everyone else does not see the menu item and, by link, sees "Your role cannot collect fees."

## Purpose
Find a student (or a family), pick what is being paid, take the money in one mode and issue the receipt.

## Entry and exit
- Comes from: the menu, 1 Fee dashboard, the Collect button on a child's Fees tab (student fixed), 4 Receipts ("Collect again")
- Goes to: 3 Receipt view after Collect (one receipt per receiving account and per child; a list when more than one)

## Fields and content
**Step 1: Find**
- **Search** (name, admission number or parent mobile; at least 2 characters; active students of the school; each hit shows name, class and division, admission number, **Due now** amount). A student of an Upcoming year shows with "Joins <year>".
- A **family** switch "Pay for brothers and sisters" appears when the child has linked siblings; it lists them with tick boxes (Q10).

**Step 2: Dues** (per selected child)
- Header: name, class, admission number, parent, **Balance** and **Credit** (if any), banners: "No approved structure for this class." (R5), "RTE: nothing to collect." , "Left school." , concession note "Concession Rs X applied."
- Table of open lines: **tick**, Head, Instalment, Due date, Amount, Concession, Paid, **Balance**, **Pay now** (editable amount, default the balance), and an "Overdue" badge. Grouped by instalment; the opening balance group first. A fine line (12b) shows with the head "Late fine".
- Quick pickers: **Collect up to** (select of instalments: "Up to Term 2 (Rs 18,000)"), **Pay all dues**, **Clear**.
- **Amount** (total of the Pay now column; read only here), or **Pay an amount** (typed; spread in the order opening balance, due date, instalment, head order; shows which lines it covers).
- **Use credit** (switch, on when credit exists: "Use Rs 500 credit").

**Step 3: Take the money** (side summary on desktop, bottom block on phone)
- **Mode** (Cash, UPI, Card, Cheque, Bank transfer).
- **Reference**: required for every mode except Cash (UPI id or transaction id, card last 4 digits and approval code, bank reference). For **Cheque**: cheque number (6 digits), bank name, cheque date.
- **Remark** (optional, up to 200).
- Summary: lines count, **Total to collect**, credit used, **Cash or amount received** (Cash only: "Amount tendered" and a computed "Change to return"), balance after.
- Receipts preview: "2 receipts will be made: BOP/26/000124 (Main account, Rs 17,500) and TRN/26/000031 (Transport firm, Rs 1,200)." (numbers shown are the next numbers, final on Collect).
- Buttons **Cancel** (clears), **Collect Rs 18,700** (primary, shows the amount; disabled when nothing is ticked or Total is 0 and no credit used).
- After success: toast "Receipt <no> issued." and the page goes to 3.

## Rules and validation
- Only the **balance** of a line can be paid; a Pay now above it: "Pay no more than Rs <balance>." (R3, `OVER_PAYMENT`). Total at least Rs 1 unless credit covers all (then "Paid from credit").
- Mode is required. Reference required except Cash: "Enter the reference." UPI id looks like `name@bank`; transaction id 6 to 30 letters and digits; card last 4 are 4 digits. Cheque number exactly 6 digits, cheque date not in the future ("Post-dated cheques are not accepted.") and not older than 3 months ("This cheque is too old."), bank name required.
- **Cash limit:** cash from one family in one day, including earlier receipts, is refused at or above Rs 2,00,000: "Cash of Rs 2,00,000 or more cannot be accepted. Use UPI, cheque or bank transfer." (R4, `CASH_LIMIT`).
- Credit used is never more than the total and never more than the credit held.
- **Stale balance:** if another cashier or a parent paid a line after this page loaded, Collect answers "The balance changed. Please check the amounts again." (`STALE_BALANCE`), reloads the lines and keeps the mode and reference typed. Collect also carries an idempotency key, so a double click makes one payment.
- Day closed: "Today is closed. Ask the Accountant to reopen it." (`DAY_CLOSED`). Year closed: "This academic year is closed." (`YEAR_CLOSED`).
- No approved structure: opening balance and ad-hoc lines can still be paid; the Fee structure part shows nothing.
- Collecting several children: one payment, one receipt per child per receiving account; total shown for the family; the print page (3) can print them together.
- A line of a head whose account is inactive cannot be paid: "The receiving account of <head> is inactive." (the Accountant fixes the account in Flow 11).
- Receipt date is always now; the page shows the date and cashier name, not editable.
- Every payment writes a log event and the ledger entries (screen 10).

## States to build
Search empty ("Type at least 2 letters"), No match, Student chosen, No dues ("Nothing is due."), No structure, RTE, Left school, Upcoming year student, Family mode, Part payment, Cheque fields, Cash change calculator, Credit used, Preview of receipts, Stale balance, Over payment error, Cash limit error, Day closed, Year closed, Collecting (button loading), Success, Loading, Error.

## Locked fields
- **Student** when opened from a child's Fees tab. **Receipt date and cashier**. **Total** (calculated).

## Exact copy
- Collect fees
- Find a student
- Pay for brothers and sisters
- Collect up to
- Pay all dues
- Pay an amount
- Use credit
- Mode
- Reference
- Cheque number
- Bank
- Cheque date
- Amount tendered
- Change to return
- Total to collect
- Collect Rs <amount>
- Receipt <no> issued.
- Nothing is due.
- Pay no more than Rs <balance>.
- The balance changed. Please check the amounts again.
- Cash of Rs 2,00,000 or more cannot be accepted. Use UPI, cheque or bank transfer.
- Post-dated cheques are not accepted.
- Today is closed. Ask the Accountant to reopen it.
- Enter the reference.

## Components
Search select, DataTable with tick boxes, number field (rupees), Select, TextField, Switch, summary Card, Alert, Button (loading), Modal for the family list on phone, `useToast`, focus on first error.

## Research notes
Brief sections 3 (Allocation, Cheque), 4 R1 to R6, R11, 9; Income Tax Act s.269ST; `release8-feature-map.md` section 7 (Collect fees).
