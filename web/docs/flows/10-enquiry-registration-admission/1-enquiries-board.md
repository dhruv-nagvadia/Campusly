# 1. Enquiries board

Flow folder: `10-enquiry-registration-admission` | Brief: `0-requirements.md` | SRS: Phases 14 | Surface: client web staff app (1440 x 900), with sidebar (School level)

Role: Receptionist, Admission Counsellor, Administrative Officer, Principal

## Purpose
See every open enquiry by stage and know who to call today.

## Entry and exit
- Comes from: sidebar Admissions
- Goes to: 2 Add enquiry, 3 Enquiry detail, 5 Share link and QR, 6 Follow-ups, 7 Registration form, 9 Applications

## Fields and content
- Header: title "Enquiries", buttons Share enquiry link, Add enquiry
- Top line: Sources this season (top 4 sources with counts)
- Toolbar: search (child, parent, mobile), filters Class wanted, Owner, Source, button Follow-ups due (count)
- Board: one column per stage New, Contacted, Visit scheduled, Visited, Registered, Lost with counts; card = child, class wanted, parent, mobile masked for Receptionist none, source tag, owner avatar, "Follow up today" or "Overdue n days"

## Rules and validation
- Open enquiry always has next follow-up date
- Registered is set only by a completed registration
- Closed admissions: banner "Admissions are closed" and Add enquiry stays allowed (desk) but public link closed

## States to draw
Default, Follow-ups due (filter), Empty (new season), Admissions closed, View only.

## Locked fields
- Add enquiry Disabled for view-only roles with reason

## Exact copy
- Enquiries
- Sources this season
- Follow up today
- Overdue <n> days
- No enquiries yet. Add the first one or share the enquiry link.

## Components
App shell, page header, KPI tile, filter chip, card, badge, avatar, empty state, alert, button.

## Research notes
Brief sections 3 to 9; SRS Phases 14 and 15.

## Built (2026-10-18)
Route `/schools/:schoolId/admissions/enquiries`. Phone and tablet: the six stages are tabs with counts and the cards of the chosen stage below; desktop from 1024 px: a three-column board (two rows); from 1536 px: six columns. Search waits for a pause in typing (2 letters or more); filters Class wanted, Owner, Source; the button Follow-ups due (n) filters to enquiries due today or late. A card links to the enquiry; a late card has a red edge, due today an amber edge. Mobile numbers are shown in full (QC1). Admissions closed shows a warning banner; the desk can still add. View-only roles see the board with Add enquiry and Share enquiry link disabled and the reason as hover text and a banner. Links under the sources line go to Follow-ups, Applications and Register a child.
