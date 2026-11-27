# 7. Add or edit leave type (drawer)

Flow folder: `13-attendance-leave-proxy` | Brief: section 3a | Part: **13a** | Surface: drawer on screen 6.

Role: HR Executive.

## Fields
Code (2 to 5 capitals or digits, unique), Name (2 to 40, unique), Kind (Casual, Sick, Earned, Maternity, Paternity, Compensatory off, On duty, Without pay, Other; fixed for system types), Paid, Uses a balance, Half day allowed, Longest at a time (1 to 365 days or blank), Notice (0 to 60 days), Back-dated up to (0 to 7 days), Document needed after (days, blank for never), Sandwich rule applies, Gender restriction (none, female, male), Statutory, Status (Active, Off), Sort order (1 to 20).

## Rules
- System types (the eight starters) cannot be deleted; kind, paid and statutory are locked and shown disabled with "This is a system leave type."; a custom type can be switched Off, not while Pending applications use it ("Pending applications use this type.").
- Maximum 12 types ("You can have at most 12 leave types.").
- Without pay is always unpaid with no balance. Maternity: no half day, female only, statutory.

## States
Validation, saving, conflict, read only, 375/768/1440/1920, Dark.
