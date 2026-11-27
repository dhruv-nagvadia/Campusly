# 20. Offer and payment (parent)

Flow folder: `10-enquiry-registration-admission` | Brief: `0-requirements.md` | SRS: Phases 15 | Surface: parent mobile web page (390 x 844), no sidebar

Role: Parent

## Purpose
Read the offer and pay the admission fee to keep the seat.

## Entry and exit
- Comes from: WhatsApp / SMS link
- Goes to: confirmation

## Fields and content
- Offer summary: child, class, amount, valid until, days left
- Payment: Pay now
- Result: Seat held, school will confirm

## Rules and validation
- Expired offer: "This offer has expired. Contact the school."
- Payment failure keeps the seat until valid until

## States to draw
Offer, Expired, Paid, Payment failed.

## Locked fields
- Pay now: Disabled after expiry

## Exact copy
- Admission offer
- Valid until <date>
- Pay Rs <amount> to confirm the seat
- This offer has expired. Contact the school.

## Components
Card, badge, button, alert.

## Research notes
Brief sections 3 to 9; SRS Phases 14 and 15.

## Built (2026-10-18)
Route `/admission/offer/:token` (open; the application token), page `src/features/admissions/public/PublicOfferPage.tsx`. Title "Admission offer"; amount ("No fee" for RTE), child, class, "Valid until <date>", days left badge, and the line that the seat is held until that date. Button "Pay Rs <amount> to confirm the seat" runs the simulated UPI payment (D5). Paid: "Seat held. The school will confirm the admission." with the reference. Expired: "This offer has expired. Contact the school." and Pay now disabled. Payment failed: "Payment failed. Your seat is held until <date>. Try again.". Admitted: "Admission is confirmed. Welcome!". No offer yet: the status line and a link to upload papers. RTE or free offers show "No fee is due. The school will confirm the admission.". Questions: QD2, QD7.
