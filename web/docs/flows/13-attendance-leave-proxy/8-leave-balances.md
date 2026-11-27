# 8. Leave balances (HR)

Flow folder: `13-attendance-leave-proxy` | Brief: sections 3d, 3e, 4B R5 and R6, 11 screens 11 and 17 | Part: **13a** | Surface: client web. Route `/schools/:schoolId/leave/balances` (menu **Leave balances**). Includes the **Requests** tab and the opening-balance import.

Role: HR Executive (adjusts, imports, applies on behalf), Principal and Administrative Officer (read, apply on behalf), Vice Principal (read).

## Fields and content
- Tabs **Balances** and **Requests**.
- **Balances**: filters Department, Leave type, Search (name or code); table: staff (name, code, designation), then one column per balance type with "9 / 12" (left of allowed) and "2 pending", **LWP days** this year; red when negative or fully used; 25 rows a page; **Export CSV** (`leave_exported`). Row actions: **Adjust balance** (screen 9), **Apply on behalf** (screen 2).
- **Requests**: all applications of the school with filters Status, Department, From, To, Search; columns number, staff, type, dates, days, status, step; a row opens screen 3.
- **Import opening balances** (button on Balances): upload a CSV (staff code, type code, days; up to 2,000 rows); a dry run lists each row as OK or the error; **Save** posts "Opening" ledger lines through one `balance_adjustment` request per file (the Principal approves). Template download.

## Rules
- Adjustments and imports raise `balance_adjustment` (Principal decides; a Principal as maker goes to a Trustee).
- Opening lines are only allowed once per staff and type per year ("Opening balance already set; use an adjustment.").
- Ledger entries are never edited or deleted; a correction is a new entry.

## States to build
Loading, Error, Empty ("No staff match."), dry run table, saving, success, read only, phone cards, 375/768/1440/1920, Dark.
