# 4. Book campus visit

Flow folder: `10-enquiry-registration-admission` | Brief: `0-requirements.md` | SRS: Phases 14 | Surface: client web staff app (1440 x 900), with sidebar (School level)

Role: Admission Counsellor, Receptionist

## Purpose
Book a campus visit with a host so the parent is received well.

## Entry and exit
- Comes from: 3 Enquiry detail
- Goes to: 3 (stage Visit scheduled)

## Fields and content
- Modal: date (working days only), time slot with seats left, host (staff), note
- Footer: Cancel, Book visit

## Rules and validation
- Visit date must be a working day
- Slot at limit: asks to pick another slot or confirm over limit
- Parent gets WhatsApp + SMS now and reminder the evening before

## States to draw
Default, Slot full, Booked toast.

## Locked fields
- Slot full options Disabled until confirm

## Exact copy
- Book campus visit
- This slot is full (<n> of <n>). Choose another slot.
- Visit booked for <date> at <time>.

## Components
Modal (Form), date field, select, textarea, alert, toast, button.

## Research notes
Brief sections 3 to 9; SRS Phases 14 and 15.

## Built (2026-10-18)
Modal opened from the enquiry detail. The time slots for the chosen date come from the server for the chosen date (working days only; a closed day shows its reason and disables Book visit). Slots show seats left; a full slot reads "Full (4 of 4)" and stays disabled until the person ticks "Book a full slot anyway"; the server also refuses an over-limit booking without that confirmation and answers "This slot is full (n of n). Choose another slot.". Host defaults to the enquiry owner. One booked visit per enquiry: book again only after cancelling. Toast: "Visit booked for <date> at <time>."
