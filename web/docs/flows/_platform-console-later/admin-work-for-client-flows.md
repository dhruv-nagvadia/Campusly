# Admin (platform console) work that the client flows create

Written 2026-10-09 on the user's instruction: admin-side work is kept in its own document and designed later in the platform console, in the style of the demo artifact (Organizations table, Create organization drawer, Plans). It is NOT part of the client design. This file is a list of what the client flows hand over, so nothing is lost.

## From flow 2 (Organization onboarding)
- Organizations list with status, owner, invite state, plan, created, trial end (artifact P01).
- Create organization on behalf of a client (assisted sign-up, decision Q14): Trust name, city, PAN, owner name, owner mobile, plan, module flags, internal note. Sends the owner invite (SMS and WhatsApp, valid 7 days). Screen docs 9 to 13 in this folder.
- Organization detail, resend or change owner invite, suspend and reactivate (manual platform hold), blocked-unpaid view from the admin side.
- Trial rules the admin must see: one trial per PAN or owner mobile (BR-23-09); trial clock stops while Suspended.
- Plans, add-ons, extra charges, estimate price list (brief section 15).

## From flow 3 (Owner first run), decided 2026-10-09
- **Document review queue.** The Owner uploads legal documents on the client side after ticking a consent line (Q9). The platform team reviews them manually when no automatic check is possible (Q6). Needs:
  - A reviewer role in the console that sees only documents In review, and only the file and the Trust name (no school data).
  - Per document: open file, then Verified, or Needs a new file with a reason that the Owner sees. Every view is written to the activity log with who and when.
  - Document statuses used on the client side: Uploaded, In review, Verified, Needs a new file.
  - Automatic checks where possible: GSTIN lookup, company registry (CIN) lookup, PAN format; bank test credit in P20. The result is shown to the reviewer.
- **Setup progress per organization:** profile complete or not, documents x of N, agreement accepted, first school created (US-02-13). Row marked when the trial ends within 3 days.
- Correct the owner mobile (support only, with reason, audited) [F2 rule 5].
- View the data processing agreement version accepted, by whom and when.
- Which document list applies per organization type (Trust, Society, Section 8). Lists are data, editable by the platform team, not fixed in code.

## Open points for the admin design later
- Reviewer role name and who holds it.
- Service level for review (hours) and the message the Owner gets.
- Which automatic checks are bought (cost per lookup).
