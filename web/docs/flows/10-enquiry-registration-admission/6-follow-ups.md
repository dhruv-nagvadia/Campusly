# 6. Follow-ups

Flow folder: `10-enquiry-registration-admission` | Brief: `0-requirements.md` | SRS: Phases 14 | Surface: client web staff app (1440 x 900), with sidebar (School level)

Role: Admission Counsellor, Administrative Officer, Principal

## Purpose
Make sure nobody waits for a call back; move work to another owner.

## Entry and exit
- Comes from: 1 (Follow-ups due), notification 9 am
- Goes to: 3 Enquiry detail

## Fields and content
- Groups by owner: enquiry, child, class, parent, mobile, due date, overdue days
- Select rows, button Reassign (owner select)
- Counters: Due today, Overdue, Overdue more than <n> days

## Rules and validation
- Principal and Administrative Officer see all owners; Counsellor sees own
- Overdue more than 3 days (configurable): daily notice to Administrative Officer and Principal
- Reassign notifies the new owner

## States to draw
Default, Reassign modal, Empty.

## Locked fields
- Reassign: Disabled for Counsellor with reason

## Exact copy
- Follow-ups
- Due today
- Overdue
- <n> enquiries assigned to <name>.
- No follow-ups due. Good work.

## Components
Page header, KPI tile, table, checkbox, modal (Form), select, empty state, button.

## Research notes
Brief sections 3 to 9; SRS Phases 14 and 15.

## Built (2026-10-18)
Route `/schools/:schoolId/admissions/follow-ups`. Three counters (Due today, Overdue, Overdue more than <n> days from settings), then one card per owner with a table (desktop) or cards (phone and tablet) and a checkbox per row, plus Select all per owner. Reassign opens a modal to choose the new owner; the toast reads "<n> enquiries assigned to <name>.". Principal and Administrative Officer see all owners (QC8); others see their own and Reassign is disabled with the reason. Empty: "No follow-ups due. Good work." A daily escalation notice is written for enquiries more than <n> days late.
