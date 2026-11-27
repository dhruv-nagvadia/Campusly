# E9. Proxy log, weekly counts and allowance

Flow folder: `13-attendance-leave-proxy` | Brief: `0-requirements-staff-leave-proxy.md` (sections 3n, 4F R50 and R60, 5 payroll, 11 screen 25, 12) | Part: **13e** | Surface: responsive web (tabs, cards that become a table on a wide screen, dialog).

Role: the people who run the chart (Principal, Vice Principal, Coordinator, Section Head, Administrative Officer), HR Executive and Trustees read. **Send for approval** only for the Principal, Vice Principal, Administrative Officer and HR Executive (`can.sendAllowance`). Nobody edits a row here. Other roles do not see the page (403: "Your role cannot open the proxy log.").

Route: `/schools/:schoolId/substitutions/log?tab=week|earlier|allowance&from=&to=&staffId=&page=&month=` (third link of the Substitutions row: Log and allowance). `tab` is `week` when missing.

## Purpose
See who has taken how many proxies this week against the limit, look back at every substitution, and prepare the monthly proxy allowance for approval.

## Tab 1: Proxies this week (`GET /substitutions/counts`)
- Line: "Week of 19 Oct 2026 to 24 Oct 2026 (Monday to Saturday). Limits: 2 a day, 4 a week."
- One row per teaching staff member, most proxies first. Columns: Teacher (name, code, designation), Today, This week (text like "3 of 4"), This month, Note.
- **Note** is text: "Over the weekly limit" (week above the limit), "At the weekly limit" (equal), "At the daily limit today" (today at the daily limit), "Not asked for proxies" when exempt, else "-". A person can have two notes.
- A box "Only teachers who took a proxy this week or this month" is ticked at first; clear it to see every teacher.
- Empty: "No proxies have been taken yet this week or this month."

## Tab 2: Earlier (`GET /substitutions/log`, 25 rows a page)
- Filters: **From**, **To** (dates, default the first of this month to 14 days ahead), **Teacher** (all, or one: matches the absent teacher and the substitute). A change goes into the address and the list goes back to page 1. "The last day cannot be before the first day" when To is before From; the list is not asked for until it is fixed.
- Columns: Date, Class and period (with the time), Absent teacher (with the reason: Approved leave, Pending leave, Marked absent, Not punched, On duty), Cover (Teacher, Merge, Library, PE or games, Supervised study, and the substitute), Status (Assigned, Needs attention, Removed; a removed row also says why), Assigned by (with "Assigned late, after the period had started" and "Limit overridden: <reason>" when there are any).
- Cards under a 960 px wide list, a table above it. Footer: "Showing 1 to 25 of 61 substitutions" with **Previous** and **Next**.
- **Export CSV** (`GET /substitutions/log?format=csv` with the same filters): downloads `proxy-log-<from>-to-<to>.csv`, toast "61 rows exported". Disabled while exporting.
- When `readOnly` (the academic year of the dates is closed): note "This academic year is closed. The records stay as they were."
- Empty: "No substitutions in these dates."

## Tab 3: Allowance (`GET /substitutions/allowance?month=`)
- A **Month** box (this month and the 11 before it). Line: "Rate Rs 100 for each proxy period after the first 2 free ones in a month."
- When the school's allowance rule is No allowance: the tab shows "The proxy allowance is off" and "The Principal can switch it on in the proxy rules. Counts are still kept in the other tabs." with a link to Rules; no table.
- Table (cards on a phone): Teacher, Proxy periods, Free, Paid periods, Amount (Rs, from paise). Total row "Total Rs 1,200". Empty month: "No proxy periods in this month."
- **Month status** as text: Not sent, Waiting for approval, Approved, Rejected, with the request number (for example REQ-0042) and, for the people who can send, a link **Open My requests** to Approvals. The data carries only the request number, so the link opens the list, not the single request.
- **Send for approval** (only `can.sendAllowance`): opens a confirm "Send the allowance for September 2026 for approval? 5 teachers, Rs 1,200. The Principal decides." Buttons **Not now**, **Send for approval**. Toast: the server text ("Allowance for September 2026 sent as REQ-0042.").
- The button is disabled with the reason visible under it (`blocked`): "The month is not over yet.", "The proxy allowance is off. ...", "No proxy period is above the free count, so there is nothing to pay.", "This month is already waiting for approval." and "This month is already approved." After a rejection the button reads **Send again for approval**.
- Errors inside the confirm: `MONTH_OPEN` says "This month is not over yet. Send it after its last day."; `NOT_SENDABLE` says "Nothing can be sent for this month." followed by the server's reason; others show the server message.
- Readers (Trustee, Coordinator, Section Head) see the line "Only the Principal, the Vice Principal, the Administrative Officer and the HR Executive send the allowance for approval." (or `can.readOnlyReason` for a Trustee) instead of the button.

## Rules
- Only a proxy with a teacher counts for the allowance; Merge, Library, PE and games and supervised study carry none (R60). Removed rows are not counted.
- A month that is waiting or approved cannot be sent again; a rejected one can.
- The log never edits or deletes a row.

## States to build
Loading skeleton, error with **Try again**, no access, each tab empty, filter error, exporting, export error alert, allowance off, allowance blocked, sending, send error in the dialog, each status. 375 / 768 / 1440 / 1920, Dark.

## Locked fields and role differences
No row can be edited here. **Send for approval** is disabled with a reason, or replaced by the role line; **Export CSV** and the filters work for everyone who can open the page. The Trustee has the same reading rights with the line "Trustees can read the chart but not change it."

## Responsive
- 375: tabs scroll inside their strip; filters one per row; every list is cards; buttons stack full width.
- 768: filters in two columns; cards in two columns.
- 1440 and 1920: filters in one row of three; a table from a list width of 960 px, inside the content width.
- No horizontal page scroll.

## Accessibility
The tab strip is a tab list with a panel for each tab; every table has a caption and column headers; cards are list items that name the teacher and the day; status and limit notes are words, not colour only; buttons name the person or month ("Send for approval, September 2026"); the export is announced by the toast.

## Downstream
The approved allowance becomes an earning line in payroll (Flow 17, `proxy_allowance` request, Principal decides); the weekly counts are what Assign and Auto-assign check (R50); the log is the source of the proxy periods in the payroll summary and of the Phase 62 reports.

## Exact copy
Title "Proxy log and allowance". Subtitle "Proxies taken this week, every earlier substitution, and the monthly allowance." Tabs "Proxies this week", "Earlier", "Allowance". Buttons "Export CSV", "Send for approval", "Send again for approval", "Previous", "Next". Statuses "Not sent", "Waiting for approval", "Approved", "Rejected".
