# Students: complete data to capture (field catalogue)

SRS: Phases 12-16 and 41-42. This is the field catalogue only; screens are specified in flow 9 (`docs/flows/9-student-records-import/`). Roles: Admission desk, Principal, Class teacher, Office staff, Parent (view / limited edit through correction request).
Legend: R required, O optional, S sensitive (consent, encrypted, masked, restricted view).

## 1. Enquiry (5.1.0)
Enquiry no. (ENQ/YY/NNNN, auto), date, academic year, branch, child first name R, surname R, gender, date of birth, class wanted, parent name R, mobile R (OTP on public form), email O, channel (walk-in, phone, website form, QR, referral, social), source and campaign, referred by (parent or staff), current school O, stage (New, Contacted, Campus visit, Registered, Admitted, Lost), owner (staff), next follow-up date (R unless Lost), lost reason (R if Lost), consent to contact R, notes. Follow-up log: date, by, note, stage change, next date. Campus visit: date, time slot, host, status (Booked, Visited, No show, Cancelled).

## 2. Registration / admission application (5.2.0, 5.3.0)
Application no. (APP/YY/NNNN), academic year, class applying for R, quota (General, Management, RTE), previous school, previous class, last result O, TC number of previous school O, siblings in school (admission nos.), age on cut-off (computed), age relaxation requested (yes, reason), registration fee (amount, mode UPI / Cash / Card, reference R for UPI and Card, receipt), interaction / test (date, time, result, remarks), decision (Offer, Waitlist, Reject; by, date, note R for reject), waitlist position, offer (valid until, fee amount, letter PDF, payment link, status), RTE lottery import (round, child name, DOB), document checklist per class (see section 5), timeline.

## 3. Student master (5.4.0)
Identity: admission no. (format per branch), student ID (system), first / middle / last name R, name as on birth certificate O, name in Gujarati O, gender R, date of birth R (not future), place of birth O, photo O (2 MB), blood group O (A+ A- B+ B- O+ O- AB+ AB-), nationality (default Indian), religion O S, caste / category (General, OBC, SC, ST, EWS) S, caste certificate no. O, sub-caste O, mother tongue, medium of instruction R, languages known, house (colour) O, status (Applicant, Active, On leave, Left, Transferred, Passed out).
Government IDs: Aadhaar (12 digits, encrypted, last 4 shown, consent R) S, UDISE+ PEN (11 digits), APAAR ID (12 digits) and APAAR status, SATS / state student ID O, birth certificate no. O.
Education: previous school, board, class passed, TC no. and date, date of joining, class and division at joining, current class, division, roll no. (per year), academic year enrolment (status, reason, date).
Inclusion and welfare: CWSN (type, % disability, certificate) S, BPL (card no.) S, RTE (yes/no, entry class) S, single girl child O, minority status O, scholarship (name, amount, DBT bank account) O, EWS certificate O.
Health: medical alert (yes/no), allergies, chronic conditions, medications, vision/hearing, vaccination status O, height, weight (at admission), emergency doctor name and phone, preferred hospital, insurance (policy no.) O, consent for first aid and emergency treatment R. S
Addresses: current address and permanent address (line 1, line 2, area, city, district, state, PIN, same-as toggle), distance from school O, transport needed (yes/no; pickup point, route later in 9.x).
Services (opted at admission): transport, hostel, canteen, library, activities / clubs, uniform and books kit. (fees in 6.x)
Family: family ID, family name, siblings (links, auto by guardian mobile), single parent / guardian case notes.

## 4. Guardians (5.4.2)
For father, mother and other guardian (up to 3 + emergency contacts): relation (Father, Mother, Guardian, Grandparent, Uncle / aunt), full name R (at least one), mobile R (primary), alternate mobile, email, occupation, employer O, annual income band O (also for RTE/EWS), education O, Aadhaar O S, photo O, address (same as student toggle), primary contact (one), emergency contact (flag), can pick up child (flag, with ID proof and photo for authorised pick-up), receives messages (flag), app access invite (yes/no, channel SMS/WhatsApp), preferred language. Legal: custody or court order note, marital status note, restricted contact (do not release child) O.
Authorised pick-up persons: name, relation, mobile, photo, ID proof, valid till.

## 5. Documents (5.4.3), per class checklist, status Missing / Uploaded / Verified / Rejected
Birth certificate, Aadhaar (if consented), previous school TC, previous report card / marksheet, passport photos, caste certificate, income certificate (EWS/RTE), disability certificate, address proof, parents' ID proof, medical / vaccination record, transfer certificate from another board (migration), RTE allotment letter, APAAR ID. File PDF/JPG/PNG up to 5 MB; version, uploaded by, verified by, rejection reason.

## 6. Consents and corrections
Consents (S): purpose (Aadhaar, category, APAAR, photo and media use, medical emergency, WhatsApp communication, data sharing with transport/third party), guardian, wording version, method (paper, OTP, app), date, withdrawn on. Correction request: field, old value, new value, reason, supporting document, status (Pending, Approved, Rejected), raised by (parent or staff), decided by. Name, DOB, category changes always need a document and approval.

## 7. Lifecycle (status changes need reason + effective date)
Admission to enrolment, division change (effective date), promotion / rollover (42), long leave, TC / exit (41: no-dues from library, store, transport, fees, hostel; TC number, leaving date, reason, conduct, class left), passed out, re-admission.

## 8. Import (5.5.0)
.xlsx / .csv up to 5,000 rows; required columns: first name, surname, DOB, gender, class, father or guardian name, guardian mobile; optional every field above by column; dry run result (valid, errors with row numbers, siblings auto-linked), error file download, history, rollback; photo bulk upload zip named by admission no. (2 MB each).

## 9. List and search needs
Columns: photo, name, admission no., class-division, roll, primary guardian mobile, status, fee dues (later). Filters: class, division, status, category, gender, RTE, CWSN, transport, house, missing documents. Search by name, admission no., mobile, Aadhaar last 4, APAAR. Bulk: division change, status, message, export.

## 10. Who sees what
Admission desk: enquiry to admission, no Aadhaar full number. Principal / Vice principal: all in branch. Class teacher: own division (read, request correction), health alerts. Subject teacher: name, roll, photo, medical alerts of own classes. Cashier: fee-related view only. Parent: own children, request correction, upload documents, consent. Platform admin: counts only.

## 11. Compliance links
DPDP Act (children's data: verifiable parental consent, purpose limits, withdrawal), RTE Act (25% entry-level seats, lottery import), UDISE+ (PEN, CWSN, category), APAAR (consent-based, 12 digits), board registrations (CBSE LOC / GSEB student data), SC/ST/OBC/EWS certificates. Confirm with a legal adviser (SRS open question).
