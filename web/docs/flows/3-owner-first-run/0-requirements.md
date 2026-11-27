# Flow 3: Owner first run (Trust setup and people). Requirements brief

Written 2026-10-09 under the working process (docs/rules/6-working-process.md). Status: **BUILT on 2026-10-17** (screens 1 to 12; see sections 12 and 13). The brief was ready with no open questions on 2026-10-09; the points in section 13 are build-time decisions to confirm.
Scope (corrected 2026-10-09): CLIENT SIDE ONLY. The platform console (admin) is separate and already exists in the demo artifact. This flow follows the artifact's client screens: Trust profile, Trust documents, Governance members with the Invite member drawer and the Access levels card (artifact P02).
Source tags: [SRS] = SRS Phase 2 (US-02-xx, FL-02-xx, FR-02-xx, BR-02-xx). [ART] = demo artifact screen. [F2] = decision in flow 2 brief. [LAW], [PRODUCT], [2nd] as in the flow 2 brief. Nothing is marked "assumed".

## 1. Purpose and roles
After the organization exists (flow 2 path A, or the admin-created invite accepted in flow 1), the Owner completes the Trust profile and settings, uploads legal documents once, accepts the data processing agreement, and invites the people who run the Trust (trustees, secretary, treasurer, MD). Then the Owner creates the first school (flow 4).

| Role (access level) | What they can do in this flow | Source |
|---|---|---|
| Owner | Everything: edit profile, settings, documents, invite/edit/remove members including owners, make owner, billing, accept the data processing agreement, request data export | FR-02-08, perm table [SRS]; DPA and export [F2] |
| Full access | Edit profile, settings, documents; invite/edit/remove members who are not Owners; no billing, no ownership actions | [SRS] |
| Approver | Sees everything, cannot edit setup; approves requests from Release 3 | [SRS] |
| View only | Sees everything, changes nothing, banner on every screen, buttons hidden or disabled | US-02-09 [SRS] |
| Platform admin | Not in this flow (sees completeness only, in the console) | US-02-13 [SRS] |

## 2. Upstream (must exist)
- Organization in Trial with one Owner, name, city, PAN, owner name, mobile (verified), owner email, plan (flow 2) [F2].
- Owner signed in (flow 1). Invited members sign in through the flow 1 invite landing (screen 10).
- Messaging: SMS and WhatsApp with an approved invite template; email optional [SRS notif].
- File storage per organization, signed links, virus scan [SRS data rules].

## 3. Already known from flow 2 (prefill, never ask twice)
Trust name, city, PAN, owner name, owner mobile, owner email, billing email (optional), plan, add-ons, trial end. The profile screen shows them prefilled. The Owner corrects the legal name here; PAN is editable until verified [F2 field table].

## 4. Fields collected in this flow
| # | Field | Format | Required | Validation / message | Why we ask (one line on screen) | Used later by |
|---|---|---|---|---|---|---|
| 1 | Registered as | Public Charitable Trust, Society, Section 8 Company | Yes | pick | Decides which documents we ask for | documents list, KYC, P2 |
| 2 | Trust legal name | text | Yes (prefilled) | "Enter the Trust name" | Printed on receipts and certificates | receipts, P20, P61 |
| 3 | Registration number | text | Yes | "Enter the registration number" | Proves the Trust exists; needed for the payment gateway | P20, KYC |
| 4 | Registration date | date | No | not in the future | Shown on certificates | P61 |
| 5 | PAN | AAAAA9999A, stored upper case | Yes (prefilled) | "PAN must be 5 letters, 4 digits, 1 letter" | Invoices, tax receipts, gateway KYC | P20, P23, P61 |
| 6 | 12AB number | text | Optional | none | Needed for donation receipts | P61 |
| 7 | 80G number | text | Optional | none | Needed for donation receipts | P61 |
| 8 | GST registration: "Is your Trust registered for GST?" then GSTIN | Yes/No; if Yes, 15 characters, first 2 digits = state code, characters 3 to 12 = PAN | Choice yes; GSTIN only if Yes | "Enter a 15 character GSTIN" ; "GSTIN does not match your PAN" (warning) | Registered buyers must be named with GSTIN on our tax invoice; unregistered buyers need only name, address and state [LAW CGST Rule 46, 2nd] | P23 |
| 9 | Registered address, city, district, PIN, state | text; PIN 6 digits; state from list | Address, city, PIN, state: yes | "PIN code must be 6 digits" | Billing address and place of supply for tax | P23, receipts |
| 10 | Official email, phone, website | email, phone, url | Official email = billing email, optional [F2] | email format | Where invoices and notices go | P23 |
| 11 | Logo | PNG or JPG, up to 2 MB | No | type and size message | Shown in the header, receipts and certificates | P66 |
| 12 | Default language | English, Gujarati, Hindi | Yes (English) | pick | New users open the app in this language | all |
| 13 | Financial year | April to March | Fixed; locked once money records exist | "Contact support" | Fees, accounts and reports follow it | P20 |
| 14 | Time zone | pick; default India Standard Time | Yes (default set) | | Dates and times everywhere | all |
| 15 | Member: full name | text | Yes | "Enter the full name" | Shown in the member list and the invite message | members |
| 16 | Member: mobile | 10-digit Indian mobile | Yes | "Enter a valid 10-digit Indian mobile number"; "This person is already a member" | The invite is sent here and it is their sign-in | flow 1 |
| 17 | Member: email | email | Optional for members; required for the Owner at first sign-in (Q4) | email format | Backup way to reach them | flow 1 |
| 18 | Member: governance role | Chairman, Managing Trustee, Trustee, Secretary, Treasurer, MD / Director, CEO | Yes | pick | Shown in lists and on approvals | P21 matrix |
| 19 | Member: access level | Full access, Approver, View only (Owner only via Make owner) | Yes | hint "Ownership is transferred separately" | Decides what they can change | all |
| 20 | Member: branch access | All branches (including new) or Only selected branches | Yes | "Pick at least one branch" | Limits which schools they see | all |
| 21 | Data processing agreement | accept online by the Owner | Yes, before go-live | version, accepted by, time, method | The law needs a contract between you and us [LAW DPDP s.8(2), 2nd]; the legal adviser writes the wording [F2] | audit |

System fields: invite sent on, expires on (7 days), status Pending / Accepted / Expired / Revoked, resend count, accepted on, last active [SRS data].

## 5. Documents (vault), list depends on "Registered as" (Q2 answered: research by type)
The SRS fixes five types for everyone (Trust deed, Registration certificate, 12AB, 80G, PAN card) [SRS FR-02-15]. That does not fit a Society or a Section 8 company, and misses what payment gateways ask. The list below replaces it. "Needed for" says why we hold it: **Profile** = proves the Trust exists, **KYC** = the payment gateway asks for it when online fee collection is switched on (flow 20/P20), **Option** = only if it applies.

**Same for every type**
| Document | Needed for | Required | Notes |
|---|---|---|---|
| Organization PAN card | Profile, KYC | Yes | Name must match registration and bank [PRODUCT PayU] |
| Signatory PAN card | KYC | Yes | Same person as the address proof [PRODUCT Razorpay] |
| Signatory address proof (Aadhaar, Voter ID or Passport) | KYC | Yes | Masked Aadhaar accepted [PRODUCT PayU] |
| Authorisation of the signatory | KYC | Yes | Trust and Society: authorisation letter or power of attorney. Section 8: board resolution or POA [PRODUCT Razorpay, PayU] |
| Beneficial owner declaration (form, with PAN of each person above the limit) | KYC | Yes | Limit: Trust 10%, Section 8 10%, Society 15% [PRODUCT Razorpay, PayU] |
| 12A / 80G / 10AC certificate | Option | No | Asked only for donation receipts (P61) and some gateway categories [PRODUCT Razorpay] |

**Public Charitable Trust only**
| Document | Needed for | Required |
|---|---|---|
| Trust deed (complete copy, notarised or registrar verified) | Profile, KYC | Yes |
| Trust registration certificate (Charity Commissioner) | Profile, KYC | Yes if registered |
| List of trustees and beneficiaries on letterhead, signed | KYC | Yes (PayU) |
| DARPAN declaration (no individual holds profit or share) | KYC | Option, only for NPO trusts (PayU) |

**Society only**
| Document | Needed for | Required |
|---|---|---|
| Society registration certificate | Profile, KYC | Yes |
| Bye-laws / memorandum (all pages) | Profile, KYC | Yes (PayU: missing pages are rejected) |
| List of members certified by the Registrar of Societies | KYC | Yes (PayU) |

**Section 8 Company only**
| Document | Needed for | Required |
|---|---|---|
| Certificate of incorporation (shows the 21-character CIN) | Profile, KYC | Yes |
| Memorandum of Association (MOA) | KYC | Yes |
| Articles of Association (AOA) | KYC | Yes |
| List of directors | KYC | Yes (bank checklists) |
| DARPAN registration proof | KYC | Option (PayU, ICICI) |

Not in this vault, by design: **bank proof** (account number, IFSC, cancelled cheque) belongs to P20 when the Trust links its bank account; **school documents** (affiliation certificate, state NOC, recognition, UDISE) belong to each school in flow 4, because they are per school, not per Trust [PRODUCT PayU asks the affiliation certificate for school merchants; Gujarat NOC is per school, 2nd].
Checklist progress shows "x of N" where N depends on the type; Option documents are not counted. If the owner changes "Registered as", documents that no longer apply are kept but marked "Not needed", never deleted.
Rules: PDF, JPG, PNG, **5 MB** [F2 decision; SRS says 10 MB, superseded]; Replace keeps the old version; files open through a short-lived signed link after a permission check; View only can open but not upload; the platform admin sees only the count, never the contents [SRS].
Sources: Razorpay KYC page for Trust, Society, Section 8 (official, read 2026-10-09); PayU activation checklist (official, read 2026-10-09); bank TASC checklists (secondary); Gujarat NOC sample and CBSE affiliation listings (secondary). The exact lists change; the company confirms them with the gateway chosen at go-live.

## 6. Screens (client side, owner first run)
1 Welcome and setup checklist (profile, documents, members, agreement, first school). 2 Trust profile (view, two cards: Legal entity; Address and settings) [ART]. 3 Edit Trust profile (Q5). 4 Trust documents (table: document, file, uploaded, status, Upload/Replace) [ART]. 5 Data processing agreement (read, accept). 6 Governance members (table + Access levels card) [ART]. 7 Invite member (drawer). 8 Edit member. 9 Make owner (OTP box). 10 Remove member (confirm). 11 Home by access level (Owner, Approver, View only). States per screen: default, empty, error, read-only, loading, invite pending/expired.

## 7. Business rules (SRS unless marked)
BR-02-01 signer is Owner. BR-02-02 at least one Owner always, and at most 2 Owners (user, Q1). BR-02-03 Owner level only through Make owner with OTP. BR-02-04 only an Owner edits or removes another Owner. BR-02-05 nobody removes themselves. BR-02-06 trustees see all branches unless limited. BR-02-07 one mobile can belong to several Trusts. BR-02-08 after a transfer the earlier Owner stays Owner until they change their own level. BR-02-09 a Trust needs one school before go-live. Invite valid 7 days; Resend restarts it. Removing ends sessions at once; past actions stay in the log. The blocked-unpaid state from flow 2 applies to every screen here (sign-in and pay screen stay) [F2].

## 8. Notifications [SRS]
Trust created (SMS, email); member invited (SMS, WhatsApp, email); invite accepted (app); access level changed (app, SMS); access removed (SMS); ownership granted (app, SMS); trial ending in 3 days (app, SMS, email). Final wording by the company and legal adviser; the invite template needs DLT approval [flow 2 brief].

## 9. Edge cases
Invite to a wrong number (revoke and re-invite). Invite expired (Resend). Mobile already a member. Mobile already in another Trust (same person, second workspace). Only Owner tries to leave. Full access tries to edit an Owner. Member limited to one branch when a new branch is created. Upload fails or wrong type. Financial year change after money records. Profile PAN differs from the flow 2 PAN (edit allowed until verified, audited). Trial blocked (unpaid): all edit actions blocked, Owner can still request export.

## 10. Sources
SRS Phase 2: US-02-01..13, FL-02-01..07, FR-02-01..16, BR-02-01..10, permissions, notifications, open questions. Demo artifact: Trust profile, Trust documents, Governance members, Invite member drawer, Access levels. Flow 2 brief sections 3, 4, 13, 14. DPDP s.8(2), Razorpay KYC lists (secondary).

## 11. Decisions and open questions (2026-10-09)
**Answered by the user (2026-10-09):**
- **Q1 Owners:** a Trust may have up to 2 Owners, and always at least 1. (Max 2 is the user's number; the "Make owner" button is hidden while 2 Owners exist.)
- **Q2 Documents:** list depends on the type chosen, researched in depth (section 5).
- **Q3 GSTIN and TAN:** "define which is standard and take that flow". Standard found: the GSTIN goes on a tax invoice only when the buyer is GST-registered (CGST Rule 46), so we ask "Registered for GST? Yes/No" and the GSTIN only on Yes (field 8). TAN is needed by the one who deducts TDS (it prints on Form 16A); it is not needed on our invoice. So TAN is **not** collected in setup. It is asked in billing (P23) only when the Trust says it deducts TDS from our fee. Whether SaaS fees attract TDS, and under which section, is not settled in the sources and goes to the tax adviser [2nd].
- **Q4 Member email:** required for the Owner (at first sign-in); optional for every other member.
- **Q5 Edit profile:** drawer, as in the artifact, and it must look good (same drawer pattern as Invite member).

- **Q6 Verification (user, 2026-10-09):** both. Use an automated check where one is possible, otherwise a manual review for now. Automated candidates to confirm per item: GSTIN (GST portal lookup), CIN (company registry lookup), PAN format (already), bank (small test credit, in P20). A PAN online lookup was "none" in flow 2 and is reopened only if a check is possible at acceptable cost. Everything else (deed, certificates, signatory proof) gets a manual review. Status per document: Uploaded, In review, Verified, Needs a new file (with reason). The owner sees the status; the review itself is done by the platform team.
- **Q7 Time zone (user):** default India Standard Time; the Owner may change it in settings (field 14).
- **Q8 MD / Director (user):** governance member only; a staff record is added separately in flow 5 if the person is employed.

- **Q9 Manual document review (user, 2026-10-09):** the review itself is admin-side work and is written in its own document, `docs/_platform-console-later/admin-work-for-client-flows.md`. On the client side the Owner must tick a required consent box at upload: "Our verification team can open this file to check it. Every view is logged." The upload button stays disabled until the box is ticked. This is an intended, owner-granted exception to the SRS rule that the platform admin cannot see contents.

## 12. API contract (built; types in `src/api/dto/trust.ts`, endpoints in `src/api/endpoints/trust.ts`, mock in `src/mock/handlers/trust.ts`)
Every call works on the Trust of the caller's **active workspace** (a trustee workspace). Reads work for every access level. Writes answer `403 PAYMENT_NEEDED` while the trial is over unpaid, `403 READ_ONLY` for Approver and View only, and `403 OWNER_ONLY` where only an Owner may act. Field errors come back as `400 VALIDATION_ERROR` with `fields`.

| Method and path | Who | What it does | Notable errors |
|---|---|---|---|
| GET `/trust/profile` | any level | Profile, `missing` labels, `gstinWarning` | |
| PUT `/trust/profile` | Owner, Full access | Saves all profile fields; name, city and PAN go to the organization; type and PAN changes are logged | field errors (exact copy in `lib/validation.ts`) |
| GET `/trust/documents` | any | Document list for the registration type, `requiredTotal`, `requiredUploaded`; documents that no longer apply come back with `applies: false` | |
| POST `/trust/documents` | Owner, Full access | Upload or replace one document (`typeKey`, `fileName`, `size`, `consent`); status becomes In review; the old file stays in history. File contents are not sent in the demo | `FILE_NOT_ALLOWED`, `CONSENT_REQUIRED`, `DOCUMENT_NOT_NEEDED` |
| GET `/trust/documents/:typeKey/history` | any | All versions, newest first | |
| POST `/trust/documents/:typeKey/open` | any | Logs the view and (real backend) returns a signed link valid 5 minutes | |
| GET `/trust/agreement` | any | Summary, full text, version, acceptance | |
| POST `/trust/agreement/accept` | Owner | `{ confirm: true }` | `CONFIRM_REQUIRED`, `OWNER_ONLY` |
| GET `/trust/members` | any | Members with status Active / Pending / Expired, `ownerCount`, `maxOwners`, schools for branch access | |
| POST `/trust/members` | Owner, Full access | Invite (name, mobile, optional email, governance role, access level, branch access). SMS + WhatsApp (+ email) with a link valid 7 days | `ALREADY_MEMBER`, `EMAIL_IN_USE` |
| PATCH `/trust/members/:id` | Owner, Full access | Edit role, level, branches, email. Only an Owner may edit an Owner; Owner level is never given here | `OWNER_ONLY`, `USE_MAKE_OWNER`, `LAST_OWNER` |
| POST `/trust/members/:id/resend` | Owner, Full access | New 7 days for a pending or expired invite (max 5 per hour per number) | `NOT_PENDING` |
| DELETE `/trust/members/:id` | Owner, Full access | Ends the access, revokes a pending invite, ends sessions that were using this Trust | `CANNOT_REMOVE_SELF`, `LAST_OWNER`, `OWNER_ONLY` |
| POST `/trust/members/:id/make-owner` | Owner | Sends a 6-digit code to the **Owner who is making the change**; returns the challenge | `MAX_OWNERS`, `NOT_ACTIVE`, `ALREADY_OWNER` |
| POST `/trust/make-owner/resend` | Owner | New code (30 s between sends, 5 per hour) | `RESEND_TOO_SOON` |
| POST `/trust/make-owner/verify` | Owner | `{ challengeId, otp }`; wrong code `OTP_INVALID`, 5 wrong codes block 15 minutes (`OTP_BLOCKED`) | |
| GET `/trust/checklist` | any | The six steps with status and lock reason, trial days | |
| POST `/trust/checklist/skip-members` | Owner, Full access | "Skip for now" on the members step | |
| GET `/trust/home` | any | Home data: schools the caller may see, plan, member counts, pending invites, setup progress | |

## 13. Built on 2026-10-17: screens, decisions, differences, open points
**Screens and routes** (all inside the app shell, trustee workspaces only; `RequireTrust` guard): 1 Setup checklist `/trust/setup`, 2 Trust profile `/trust/profile`, 3 Edit profile (drawer on 2), 4 Trust documents `/trust/documents`, 5 Upload document (drawer on 4; History is a dialog), 6 Data processing agreement `/trust/agreement`, 7 Governance members `/trust/members`, 8 Invite member and 9 Edit member (one drawer), 10 Make owner (dialog), 11 Remove member (dialog), 12 Home by access level `/home` (HomePage hands trustee workspaces to `TrustHomePage`). Flow 2 Welcome "Continue setup" opens `/trust/setup`. Menu items Setup checklist, Trust profile, Governance members, Trust documents and a new Data processing agreement item point to the real routes.

**Decisions made while building (please confirm):**
1. **Make owner** sends the code as soon as the dialog opens (as the screen doc draws it). The code goes to the Owner making the change, not to the person being promoted.
2. **A person who already has an account** (another Trust, or school staff) is added as Active at once and gets an SMS and WhatsApp message; no invite link is created. A new number gets the 7-day invite.
3. **An Owner may lower an Owner's level in Edit** (BR-02-08: they stay Owner "until they change their own level"), never raise it; at least one Owner must remain.
4. **Approver and View only** see the same banner and the same read-only screens (the screen docs say so). The Approver Home adds "Waiting for you" with the text "Nothing is waiting for you. Requests that need your approval will appear here." (new copy).
5. **Members screen has a search box** (not in the screen doc) so the "no results" state exists. On a phone the table becomes cards, with the reason shown under a disabled Edit or Remove.
6. **Time zone** offers India Standard Time, Gulf Standard Time and Singapore Time. **Language** offers English, Gujarati and Hindi but the app is English only (D2): the choice is stored, not applied.
7. **Logo and documents**: only the file name, size and type are stored; file contents are not kept in the demo. "Open" shows a message instead of a file. A real backend stores files and returns signed links.
8. **Document review is simulated by the seed**: statuses Verified, In review and Needs a new file exist only in the seed for Demo Education Trust. Nothing moves a new upload past In review until the platform console reviews it (admin work, `_platform-console-later/admin-work-for-client-flows.md`).
9. **Agreement text** is working text, shown with a warning "This is working text. The final wording is added after our legal adviser has checked it." until the adviser supplies the wording.
10. **Checklist links** "Create school" and "Open school" go to `/planned/schools` until flow 4 exists. The Plan card on Home shows the plan, students and trial end; amounts and next bill wait for the billing flow.
11. A removed member's open sessions in this Trust end at once; their next call answers "You were signed out".
12. The checklist counts the members step as done once anyone besides the first Owner is invited, or the Owner skips it.
13. Branch access: "Only selected branches" is disabled with a reason until the Trust has a school.

**Not built (waiting on something else):** Owner email asked at first sign-in (flow 1 sign-in does not ask yet; Q4); in-app notifications and the "trial ending in 3 days" message; automated checks of GSTIN and CIN (Q6, manual review for now); billing pay screen.
