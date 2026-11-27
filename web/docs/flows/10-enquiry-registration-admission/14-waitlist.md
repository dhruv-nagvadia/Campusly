# 14. Waitlist

Flow folder: `10-enquiry-registration-admission` | Brief: `0-requirements.md` | SRS: Phases 15 | Surface: client web staff app (1440 x 900), with sidebar (School level)

Role: Principal, Administrative Officer

## Purpose
Offer a freed seat to the next child and keep the order fair.

## Entry and exit
- Comes from: 9, notification Seat free
- Goes to: 11, 12

## Fields and content
- Class tabs; table: position, child, application, waitlisted on, reason; seat free banner
- Button Offer seat on a row; Offer to another child needs a note

## Rules and validation
- Position renumbers when a child leaves
- Out-of-order offer needs a note
- Waitlist stays with the season (carry over: open point)

## States to draw
Default, Seat free, Offer out of order (note), Empty.

## Locked fields
- Offer seat: Disabled when no seat is free with reason

## Exact copy
- Waitlist
- Position <n>
- A seat is free in Class <class>.
- Write why this child is offered before position 1.

## Components
Tabs, table, badge, modal (Form), textarea, alert, empty state, button.

## Research notes
Brief sections 3 to 9; SRS Phases 14 and 15.

## Built (2026-10-18)
Route `/schools/:schoolId/admissions/waitlist` (`?classKey=`), page `src/features/admissions/pages/WaitlistPage.tsx`. Tabs by class with the number waiting; the class with a free seat opens first. Banner "A seat is free in <class>." when a seat is free and someone waits, otherwise "No seat is free in <class> now.". Table: Position <n>, child, application (with the RTE or Management tag), waitlisted on, reason, Offer seat. Offer seat is disabled with the reason when the class has no free seat or the role cannot offer. The modal (Offer seat) has the offer fields and letter preview (screen 12) and the button Send offer; a child below position 1 also needs a written note ("Write why this child is offered before position 1."), which is kept and logged as out of order. Management quota children go to the Trustee. Empty: "Nobody is waiting.". Questions: QD5.
