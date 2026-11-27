# 10. Cancel certificate (Principal)

Flow folder: `10b-id-cards-certificates` | Brief: `0-requirements.md` | SRS: Phase 16 | Surface: client web staff app (1440 x 900), with sidebar (School level)

Role: Principal

## Purpose
Void a certificate issued by mistake; the serial number stays in the register.

## Entry and exit
- Comes from: 7 Principal view
- Goes to: 7 (Cancelled)

## Fields and content
- Confirmation text: "The QR code will show cancelled when scanned. The serial number is never reused."
- Reason (required)
- Buttons: Keep certificate, Cancel certificate

## Rules and validation
- Reason required
- Parent notified; document stamped CANCELLED
- Issued and waiting certificates are both allowed

## States to draw
Default, Reason error, Cancelled result (7 Cancelled).

## Locked fields
- None.

## Exact copy
- Cancel certificate
- Reason
- Enter a reason
- <no.> cancelled

## Components
Modal (Destructive), text area, button, toast.

## Research notes
Brief sections 3 to 10; SRS Phase 16; artifact reference in `docs/reference/release8-feature-map.md` section 5.
