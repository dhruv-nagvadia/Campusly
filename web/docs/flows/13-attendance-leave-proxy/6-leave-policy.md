# 6. Leave policy

Flow folder: `13-attendance-leave-proxy` | Brief: sections 3a, 3b, 4B (R1 to R9), 10 | Part: **13a** | Surface: client web. Route `/schools/:schoolId/leave/policy` (menu **Leave policy**).

Role: HR Executive edits. Principal, Administrative Officer, Vice Principal read. Others cannot open it.

## Purpose
Set the leave types, the days each staff category gets, and the school-wide leave settings.

## Fields and content
- Banner "Starter values. Confirm with your school." until HR saves once.
- **Leave types** table: code, name, kind, paid, balance, half day, status; **Add leave type** opens screen 7; a row edits. Up to 12 types.
- **Days per year** table: one row per type that uses a balance; columns **Teaching** and **Non-teaching** days (0 to 365, steps of 0.5), credit mode (Yearly, Monthly), pro-rata for a joiner, eligible employment types, wait after joining (days), carry forward limit, encashment (Not allowed, At exit only, At year end up to N days), effective from.
- **School settings**: Saturday counts as (1 day, 0.5 day; only when the school's Saturday rule is half day), sandwich rule (off), apply for today (on), sick leave can be applied after return (3 days), reminder after (24 hours, 1 to 72). The approval chain is on the Approval rules page of the Trust.
- Plain-language preview line: "Teachers get 12 CL and 10 SL a year; office staff get 12 CL, 10 SL and 15 EL."
- **Save** and **Discard changes**.

## Rules and validation
- Lowering a quota below days already used by someone warns first: "3 people have already used more than this. Their balances will show negative." (BELOW_USED, confirm to continue).
- A change applies from **Effective from**; past days are never recalculated.
- Codes unique, names unique ("Code already used", "Already exists").
- Without pay is always unpaid and has no balance; Maternity is female only and statutory.
- A closed year makes the page read only.

## States to build
Loading, Error, Saving, Success toast, Read only (disabled fields with "Only the HR Executive can change the leave policy."), Phone stacks, 375/768/1440/1920, Dark.

## Exact copy
- Leave policy
- Leave types
- Days per year
- Starter values. Confirm with your school.
- Only the HR Executive can change the leave policy.
