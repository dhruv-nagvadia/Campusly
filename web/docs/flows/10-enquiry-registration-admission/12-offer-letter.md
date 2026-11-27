# 12. Offer letter

Flow folder: `10-enquiry-registration-admission` | Brief: `0-requirements.md` | SRS: Phases 15 | Surface: client web staff app (1440 x 900), with sidebar (School level)

Role: Administrative Officer, Principal

## Purpose
Check the letter and send it with the payment link.

## Entry and exit
- Comes from: 11 Approve
- Goes to: 10 (stage Offer sent)

## Fields and content
- Letter preview (English or Gujarati switch): school, child, class, fee amount, valid until, payment link
- Fields: language, validity days, amount
- Footer: Cancel, Send offer

## Rules and validation
- Validity 1 to 60 days
- Amount per approved fee structure; advance when structure not approved
- Extend only while a seat is available

## States to draw
Default, Gujarati, Extend offer modal, Sent.

## Locked fields
- Amount: Disabled when fee structure exists with reason

## Exact copy
- Offer letter
- Valid until <date>
- Send offer
- Offer sent to the parent on WhatsApp and SMS.

## Components
Card, segmented control, text field, date field, alert, button, modal.

## Research notes
Brief sections 3 to 9; SRS Phases 14 and 15.

## Built (2026-10-18)
Part of the Decision panel (screen 11) and of "Offer seat" on the Waitlist (screen 14); code `parts/OfferTerms.tsx` and `parts/offerLetter.ts`. Fields: language (English or Gujarati switch), Valid for (days, 1 to 60, error "Enter a whole number of days from 1 to 60"), Amount to pay (0 to 5,00,000; fixed at 0 with the reason "No fee for an RTE child"). The preview shows school, "Admission offer" (or the Gujarati title), the child, class and year, the fee, "Valid until <date>" (last day of validity), the payment link and the line that the seat is held until that date. "Send offer" on the Waitlist modal, "Approve and send offer" in the Decision panel; the toast is "Offer sent to the parent on WhatsApp and SMS.". Extend offer is a dialog on the detail page (days 1 to 60; "An offer can be extended only while a seat is available."; works on an Expired offer too); Record admission fee is a dialog for the desk. Questions: QD2, QD7.
