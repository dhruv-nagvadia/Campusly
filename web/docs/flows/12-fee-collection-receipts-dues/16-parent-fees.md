# 16. Parent fees (per child)

Flow folder: `12-fee-collection-receipts-dues` | Brief: `0-requirements.md` (sections 3 "Online payment", 4 R3 R6 R12, 9, Q2) | SRS: Phase 22 | Surface: client web, Parent workspace (signed in), one page. Part of **Flow 12c**.

Role: Parent (workspace kind Parent). Route `/parent/fees`. Menu: Family > Fees. Also a card on Home.

## Purpose
Let a parent see what each child owes and pay it online, for one child or for brothers and sisters in one go.

## Entry and exit
- Comes from: the menu, the Home card, the SMS or reminder link (it opens the same page after sign-in), 17 Pay (back), 18 Receipts.
- Goes to: 17 Pay (after **Pay**), 18 Parent receipts.

## Fields and content
- Who sees which children: every child of the family whose guardian mobile is the signed-in number, in this school, with status active or detained (a child who left is shown with the note "Left school", dues readable, not payable online). The workspace's own child is shown first. (Partner list #48.)
- Header: school name and academic year. If the year is closed or upcoming-only, a banner explains it.
- One **card per child**: name, class, admission number; figures **Due now** (items due on or before today, including fines), **Total due** (all open items), **Credit** (only when above zero; "Credit Rs x is kept for the school counter. Online payments do not use credit."), and the **open lines** table: Fee head, Period, Due date, Amount, Concession, Paid, Balance, a badge **Overdue** (due date passed) or **Late fine**.
- A **checkbox** on each open line. Lines are in the school's order (late fines, opening balance, then due date, instalment, head order). Ticking a line ticks every line above it; clearing a line clears every line below it. A parent pays whole lines (no part amount online). First visit default: every line due on or before today is ticked; when none is due, the first instalment is ticked.
- Per child: **Select all dues** and **Clear** text buttons.
- A **summary bar** at the bottom of the page (sticky): "Paying Rs <total> for <n> child(ren), <m> lines" and the button **Pay Rs <total>** (disabled with a reason when nothing is ticked or online payment is off).
- **Payments waiting**: when an order is still Pending, a notice "A payment of Rs x started at <time> is waiting for the bank." with **Check status** (opens 17).
- A link **Receipts** to 18.

## Rules and validation
- Pay creates an order (17). If a balance changed since the page loaded (counter payment, new fine, waiver) the server answers `STALE_BALANCE` and the page reloads with "A fee balance changed. Please check the amounts again."
- Online payment must be on for the school and at least one method switched on (19, Settings): otherwise the Pay button is disabled with "Online payment is not available now. Please pay at the school counter."
- Nothing is payable when the closed year or school is frozen: "This academic year is closed." / the frozen banner.
- A child with no approved structure shows "No approved structure yet. Ask the school office." (opening balance and charges still show).
- A child with nothing owed shows "No fees due." with a check mark.
- Amounts are whole rupees, shown with `formatPaise`.
- Parents never see other families' children; a request for another child's line is refused as not found.

## States to build
Loading (skeleton cards), Error with retry, Empty (no child found: "No child is linked to this mobile number. Ask the school office."), No dues, Online off, Closed year, Pending order notice, Phone cards (lines become stacked rows), 375/768/1440/1920, Dark.

## Locked fields
Everything except the line checkboxes (amounts cannot be edited: "You pay the full balance of each line.").

## Exact copy
- Fees
- Due now
- Total due
- Select all dues
- Clear
- Paying Rs <total> for <n> children
- Pay Rs <total>
- Overdue
- Late fine
- No fees due.
- No child is linked to this mobile number. Ask the school office.
- You pay the full balance of each line.
- Online payment is not available now. Please pay at the school counter.
- A fee balance changed. Please check the amounts again.

## Components
PageHeader, Card, DataTable (desktop) or stacked list (phone), Checkbox, Badge, Alert, Button, EmptyState, Skeleton, QueryState.

## Research notes
Brief sections 3, 9. SRS phase 22 (parent web). Orders are the gateway's only handle on a payment, so ticking is the whole interface.
