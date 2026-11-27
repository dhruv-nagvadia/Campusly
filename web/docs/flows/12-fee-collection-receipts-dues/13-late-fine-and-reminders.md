# 13. Late fine and reminders (settings)

Flow folder: `12-fee-collection-receipts-dues` | Brief: `0-requirements.md` (sections 3 "Late fine rule" and "Reminder schedule", 4 R9, Q4, Q9) | SRS: Phase 20 | Surface: client web staff app, one page with two cards. Part of **Flow 12b**.

Role: Principal (turns the late fine on or off and may change everything), Accountant (changes the amounts and the reminder steps, but not the switch), Cashier, Administrative Officer and Trustees (read only). Route `/schools/:schoolId/fees/fine-reminders`. Menu: Fees > Fine and reminders (Principal, Accountant); linked from 11.

## Purpose
Decide whether and how the school charges a late fine, and which reminders go to parents and when.

## Entry and exit
- Comes from: the menu, 11 Defaulters banner, 15 Reminders log.
- Goes to: 11 Defaulters, 15 Reminders log.

## Fields and content
### Card 1: Late fine
- **Charge a late fine** (switch, default off). Only the Principal can change it; for others it is disabled with "Only the Principal can turn late fines on or off."
- **Fine type**: Flat per instalment, Per day, Per month (default Per month).
- **Amount** (rupees, whole, 1 to 10,000; default 100). The label follows the type: "Rs per instalment", "Rs per day", "Rs per month".
- **Grace days** (0 to 60, default 10): fines start the day after due date plus grace days.
- **Highest fine per instalment** (rupees, empty means no limit; default 1,000).
- **Fines start from** (date, default the first day of the academic year): items due before this date never get a fine.
- Locked note: "Fines are charged on compulsory fees only (not on optional services, one-time fees or other charges). A fine is never charged on a fine."
- **Example** line that updates while typing: "An instalment due 10 Oct pays Rs <x> on 31 Oct and Rs <y> on 30 Nov." (calculated with the same function as the server).
- Buttons **Save** and **Discard changes**. Turning the switch off keeps every fine already charged and stops new ones: the confirm text says so.

### Card 2: Reminders
- Table of steps, each with a **Send** switch: 3 days before the due date, On the due date, 3 days after, 7 days after, 15 days after, 30 days after (defaults all on). Steps cannot be added or renamed in this release.
- **Channels** shown as an ordered list: App, WhatsApp, SMS, each with a switch (default on). Locked note: "A reminder goes by the first channel that works for the parent. The App needs the parent to be signed in to the Parent app; until then WhatsApp is used. Messages are written to the outbox in this release."
- **Send due reminders now** button (Cashier, Accountant): runs the schedule for today and shows "Reminders sent to <n> parents. <m> skipped." plus a link to 15. Text under the button: "Last run <date and time by name>" or "Not run yet".
- Buttons **Save** and **Discard changes** for the steps and channels.

## Rules and validation
- Amount: whole rupees, 1 to 10,000: "Enter an amount from 1 to 10,000." Grace: "Grace days must be from 0 to 60." Highest fine: not below the amount: "The highest fine cannot be below the amount." Date required.
- At least one channel and one step must stay on while a step is on: "Keep at least one channel on."
- Changing the rule never changes fines already charged; it applies to the next calculation. The page says so under the Save button.
- A reminder step is sent at most once per child and due date (the log keeps the key), so running twice in a day sends nothing new. A missed step is not sent late if a later step has already been reached: the latest reached step goes once.
- Saving writes `fine_rule_changed` or `reminder_schedule_changed` with the old and new values.
- Closed year or locked school: read only, with the banner.

## States to build
Loading, Error, Switch off, Switch on, Dirty (Save enabled), Saving, Field errors, Done toasts ("Late fine settings saved.", "Reminder settings saved."), Run reminders running and result, Read only, Phone width.

## Locked fields
Switch (for non-Principals), all fields for read only roles, the explanatory notes, the example result.

## Exact copy
- Fine and reminders
- Late fine
- Charge a late fine
- Fine type
- Flat per instalment
- Per day
- Per month
- Grace days
- Highest fine per instalment
- Fines start from
- Reminders
- Send due reminders now
- Enter an amount from 1 to 10,000.
- Grace days must be from 0 to 60.
- The highest fine cannot be below the amount.
- Keep at least one channel on.
- Only the Principal can turn late fines on or off.
- Late fine settings saved.
- Reminder settings saved.

## Components
PageHeader, Card, Switch, Select, TextField, DataTable, Button, Alert, ConfirmDialog or Modal, `useToast`.

## Research notes
Brief sections 3, 4 (R9) and Q4, Q9 (defaults accepted 2026-10-18).
