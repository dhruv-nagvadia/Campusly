# Flow 10b: ID cards and certificates: requirements brief

> **OUT OF SCOPE FOR NOW (user, 2026-10-18).** ID cards (and the certificates of this flow) are parked: do not build them, do not plan screens, menu items or fields for them, and do not wait for them. This brief stays as written in case the school asks for it later; the decision to start it must come from the user. Where another flow mentions ID cards or these certificates, read it as "later, if required".

Written 2026-10-13. Sources: SRS Phase 16 (ID cards and basic certificates; 14 stories, 6 flows, 15 FR, 8 BR, 8 screens), SRS Phase 12 and 13 (student record), Release 8 artifact views `idcards` and `certs` (reference only), DPDP Act 2023, flow 4 (branch profile), flow 9 brief (fields deferred to Phase 16), flow 10 brief (admission data). Scope: Phase 16 only. Transfer and leaving certificates are Phase 32 / 41 (flow 16).

## 1. Purpose and roles
Print student ID cards and issue everyday certificates (bonafide, character, study, date of birth) from the student record without retyping. Every certificate has a serial number in a register and a QR code that anyone can scan to check it is genuine. ID cards are designed once per branch, printed by division or sent to a card vendor with photos.

| Role | Can do (SRS perm) |
|---|---|
| Administrative Officer | Design ID cards, print and export, vendor export, reprint, issue certificates, send to parent, view and export the register |
| Office Staff | Issue certificates and print ID sheets if given the right; no vendor export |
| Principal | All of the above; sign, sign all, cancel certificates, edit templates and certificate settings |
| Vice Principal | Sign certificates when named as signing authority |
| Class Teacher | See the ID card preview of own division (read only) |
| Security Guard | Scan card QR in the Staff app and see validity with photo |
| Parent | View and download issued certificates of own children (Parent app) |
| Anyone with the paper | Public verification page: no sign-in, minimum data |
| System | Serial numbers, QR codes, PDF files, replaced-card marking, notifications, logs |

## 2. Upstream (must exist)
| Need | From | Flow |
|---|---|---|
| Student with admission number, name, gender, date of birth (figures and words), photo, blood group, status Active | Student records | 9 |
| Enrolment with class, division, roll number for the current year | Student records, divisions | 9 |
| Primary guardian name (for "son of" / "daughter of") and emergency contact flag | Family tab | 9 |
| Branch name, address, phone, board affiliation and number, UDISE code, logo | School profile | 4 |
| Principal exists; Vice Principal for named signing authority | Leadership | 5 |
| Principal's signature image | uploaded in 10b screen 8 (settings) | 10b |
| Parent app and WhatsApp notification templates (DLT) | Platform | 1 |
| Bus route on card | Transport allocation | P47, later (field empty until then) |
| Charge for duplicate card or certificate (only if switched on) | Fee flow | 12 (later) |

## 3. Data collected
### 3.1 Fields added to the student record here (deferred from flow 9, user answer 1 of flow 9)
| Field | Format and validation | Req | Who edits | Audited | Used by |
|---|---|---|---|---|---|
| Name in Gujarati | up to 100 Gujarati-script characters | O, required to issue a Gujarati certificate | Administrative Officer, from Student certificates tab or the issue form | Yes | Gujarati certificates, report cards (P37), TC (P41) |
| Name as on birth certificate | up to 150 letters | O | Administrative Officer | Yes | Date of birth certificate (shown as "as per birth certificate" when different), TC |
Both change by a direct edit with audit (they are not the legal name). Legal name, date of birth and gender still change only through a correction request (flow 9 screen 8, SRS BR-16-05).

### 3.2 ID card design (one default per branch, extra designs for class ranges)
| Field | Format and validation | Req | Notes |
|---|---|---|---|
| Design name | up to 40 | R | "Default", "Pre-primary" |
| Layout | Vertical or Horizontal | R | preview front and back |
| Colour | one of 5 preset colours or own hex | R | header colour |
| Logo | PNG or JPG up to 1 MB; default = school logo from flow 4 | O | override for cards only |
| Card size | CR80 86 x 54 mm or custom 40 to 120 mm wide and high | R | export size |
| Show on card | Photo, Blood group, Date of birth, Emergency contact, Address, Bus route, QR code, Principal's signature | R each | front always has school name, city, academic year, student name, class and division, roll number, admission number |
| Back text | fixed: "If found, please return to" + school address and phone; "Valid for <year>. Non-transferable." | fixed | |
| Applies to classes | all, or class range | R | second design for Nursery to Sr KG |

### 3.3 ID card issue (one row per printed or reprinted card)
Student, academic year, card code (random, in QR), issued on, reissue count, reason (Lost, Damaged, Details changed), status (Valid, Replaced, Expired), issued by. Card is valid for one academic year and shows it (BR-16-07).

### 3.4 Certificate template (per branch, type, language)
Type (Bonafide, Character, Study, Date of birth), language (English, Gujarati), title, body with merge fields, version, edited by, edited on. Mandatory merge fields: student name, admission number. Issued certificates keep the version they used (US-16-09). Hindi is not in this release.

### 3.5 Certificate
Serial number `TYPE/year/running no.` (BON, CHR, STU, DOB; example BON/2026/014; series per branch, type and calendar year, no gaps, never reused), type, student, academic year, purpose (required, up to 100), language, status (Awaiting signature, Issued, Cancelled), date, prepared by, signed by (name and designation), signed at, verification code (6 letters and digits, unique), "Print on letterhead" flag, cancel reason and cancelled by and on, template version, PDF.

### 3.6 Certificate settings (branch, Principal edits)
Signing authority: Principal, or a named Vice Principal (shown on the certificate with name and designation); Principal's signature image (PNG or JPG up to 1 MB); default "Print on letterhead" (off); charge for certificates and duplicate ID cards (off by default; amount per certificate type and for duplicate card).

### 3.7 Verification log
Code, document kind (card, certificate), time, result (Genuine, Cancelled, Replaced, Not valid, Not found), device hash. Limit: 20 wrong codes per device per hour.

## 4. Statuses and rules (SRS)
- Certificate lifecycle: Awaiting signature -> Issued -> Cancelled (cancel is also allowed from Awaiting signature). Only the Principal or a named signing authority signs; only the Principal cancels with a reason (BR-16-03, FR-16-13).
- If the Principal issues a certificate herself, it is signed at once (US-16-10). This is the SRS rule for signing; it is not an approval request, so "maker never approves" of the approval engine does not apply to certificates.
- Certificates only for students with status Active; students who left get a transfer or leaving certificate (BR-16-04, flow 16).
- Certificate text comes only from the student record; a wrong name or date of birth is corrected first (BR-16-05). When a correction is approved, flow 9 lists certificates and cards that carry the old value (flow 9 screens 8 and 9); this flow shows them on the Student certificates tab with a "Cancel and reissue" action for the Principal.
- Every certificate carries a QR and a code (BR-16-01). Serial number is never reused (BR-16-02).
- Public verification shows the minimum needed to match the paper and never address, mobile or date of birth (BR-16-06). QR holds only a random code.
- Vendor exports contain children's personal data: Administrative Officer or Principal only; confirm before download; logged (BR-16-08).
- Cards: missing photo shows initials placeholder and marks the card; blood group line is left out when empty; roll number empty is warned (FL-16-02 E1).
- Certificate PDF carries the full school header (name, address, board and affiliation number, UDISE) unless "Print on letterhead" is on (user answer 3).
- Reprint: old QR then shows "This card has been replaced". When the charge setting is on, a reprint adds an ad-hoc fee item (user answer 4); the fee flow 12 collects it.
- Time target: a bonafide from the student profile in under one minute (US-16-08).

## 5. Downstream
| Consumer | Uses | Flow / phase |
|---|---|---|
| Parent app | Issued certificates list, PDF, cancelled marking | apps (P31, P60) |
| Staff app | Security guard QR scan with photo | apps (P43 gate) |
| Fee flow | Ad-hoc charge for duplicate card or certificate (if on) | 12 (P19) |
| Transfer certificate and leaving certificate | Name in Gujarati, name as on birth certificate, register series | 16 (P41, P32) |
| Report cards | Name in Gujarati, logo, signature | 15 (P37) |
| Approvals inbox | Count and rows "Certificates to sign" | page 10 boards 23 to 25 (Principal) |
| Reports and compliance | Counts by type, exports | P61 to P64 |
| Activity log | design change, export, issue, signature, cancel, reissue | flow 1 |

## 6. Documents checklist
| Document | Format | Limit | Who verifies |
|---|---|---|---|
| School logo for cards (optional override) | PNG, JPG | 1 MB | Officer sees preview |
| Principal's signature image | PNG, JPG | 1 MB | Principal uploads own |
| Student photo (from flow 9) | JPG, PNG, face clearly visible | 2 MB (flow 9) | Officer, missing list shown before print |

## 7. Notifications (SRS)
Certificate created by office -> Principal (app, web inbox): "<type> for <student> is waiting for your signature."
Certificate signed -> Parent (app, WhatsApp): "<type> for <student> is ready. Download: <link>"
Certificate signed -> Administrative Officer (web): "<no.> signed by the Principal."
Certificate cancelled -> Parent (app): "<type> no. <no.> has been cancelled by the school."
Export ready -> Administrative Officer (web): "ID card file for <division> is ready to download."

## 8. Legal and compliance (India)
- DPDP Act 2023: children's data in vendor exports (confirm before download, logged); public page shows only school, first name, class and status; QR code holds no personal data; parent can see only own child's certificates.
- Board wording: GSEB and CBSE wording for each certificate is not fixed by this brief. Templates are editable by the Principal and ship as default wording; the school confirms the wording with its board or legal adviser (open, non-blocking).
- Serial register kept permanently; cancelled certificates stay in it (BR-16-02).

## 9. Edge cases
Student left (use TC flow); name or date of birth changed after issue (warning, cancel and reissue); empty merge field (names the field, links to the student); no photo, no blood group, no roll number; division with no enrolled students (not offered); large school export (prepared in background, "ready" message); two designs (pre-primary); parent scans with another phone (public page only); more than 20 wrong codes (blocked for a while); Principal away (Vice Principal as signing authority); cancelled certificate already sent to parent (parent app shows CANCELLED, parent notified); sibling with the same guardian (one primary guardian used).

## 10. Decisions (user answers 2026-10-13)
1. Digital signature: signature image plus name, designation and time; Vice Principal can be the named signing authority; legal DSC / Aadhaar eSign is a later upgrade.
2. Date of birth certificate quotes school records and admission number; no General Register number field.
3. Certificate PDF carries the full header; a "Print on letterhead" switch leaves the header space blank.
4. Charge for certificates and duplicate ID cards is optional and off by default; when on it adds an ad-hoc fee item in flow 12.

## 11. Open, non-blocking (not assumed; shown as configurable or not in this release)
- Exact GSEB and CBSE wording per certificate: default wording is editable; school confirms.
- Card printers and sizes in use: CR80 and custom size are offered; nothing else assumed.
- Parent requests a certificate from the app (days to issue): not in this release (SRS: planned later).
- Staff ID cards with the same designer: not in this release.
- Hindi template: not in this release.
- Series year basis: SRS FR-16-10 and the artifact use the calendar year; kept as defined there.
- Legal digital signature (DSC, Aadhaar eSign): later upgrade.

## 12. Screens (docs 1 to 11)
Staff web (1440 x 900, Administrative Officer): 1 ID card designer, 2 ID card print sheet, 3 Vendor export, 4 Student certificates tab (with Reprint ID card), 5 Certificates register, 6 Issue certificate, 7 Certificate view, 8 Certificate templates and settings.
Staff web (Principal): 9 Sign certificates (waiting list, Sign all), 10 Cancel certificate.
Public (mobile web 390 x 844): 11 Verify a card or certificate.
Drawn later with the apps: Parent app certificate list and PDF (Parent app flow), Security guard QR scan with photo (Staff app flow).
