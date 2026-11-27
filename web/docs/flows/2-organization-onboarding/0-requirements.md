# Flow 2: Organization onboarding. Requirements brief

Written 2026-10-09 under the working process (docs/rules/6-working-process.md). Status: **BUILT for path A on 2026-10-17** (screens 1 to 8 and 14; see sections 16 and 17). **Changed the same day by the billing redesign:** sign-up has 3 steps (Trust, Owner, Review); plan, add-ons and price moved to New school in flow 4 (section 18 below). Path B (platform console) is built with the console. Answers from the user on 2026-10-09 are in section 13.

Source tags: [SRS] = SRS phase or story id. [LAW] = statute or regulator. [PRODUCT] = comparable product documentation. [USER] = decision recorded in `docs/flows/_platform-console-later/requirements-map.md`. [2nd] = secondary web source, needs professional confirmation. Nothing here is marked "assumed". Unsettled points are in section 12.

## 1. Purpose and roles
Platform admin creates the customer organization (the Trust, the billing entity) and invites its owner. The owner then completes the Trust profile and documents (flow 3), creates schools and chooses a plan (P23).

| Role | What they do | Source |
|---|---|---|
| Platform admin (Super admin, Support) | Create, view, edit plan and module flags, resend or change the invite, suspend, reactivate | US-01-05..08 [SRS] |
| Organization owner (Trust Owner) | Receives the invite; does not act in this flow (acts in flow 1, then flow 3) | US-02-01 [SRS] |
| Platform finance (if separate) | Not defined in the SRS for this flow | Not yet defined |

Platform admin cannot read student, fee or staff data of the organization by default; support access needs an owner grant, time-limited and logged [SRS access rules].

## 2. Upstream (must exist)
- Platform admin account that has passed console sign-in and two-step (flow 1, screens 14, 15, 19) [USER R16, R17].
- Plans catalogue and module flags defined in the console (US-01-08). Prices are prototype values (₹100, ₹200, ₹400 per student per year, P23) and are a data setting, never typed on screens [SRS P23 open questions].
- Messaging providers contracted (SMS with DLT, WhatsApp Business) before an invite can be sent [SRS P1 pre-condition]. The platform must hold a DLT Principal Entity, a 6-character header and approved templates for the invite SMS [LAW TRAI DLT, 2nd].
- Platform company GSTIN and a payment gateway supporting UPI Autopay and card mandates, needed before billing goes live, not before organization creation [SRS P23].

## 3. Fields collected in this flow (admin side)
Principle: collect at creation only what the platform needs to create the tenant, send the invite, bill and stop duplicate trials. Legal identity is collected from the owner in flow 3 (P2), because the owner holds the documents and the DPDP Act asks to collect only what is needed now [LAW DPDP s.6, 2nd; SRS P6 note]. Whether the admin should collect more is Q1.

| # | Field | Type / format | Required | Validation | Example | Why | Used later by | Who edits | Audited | Verified |
|---|---|---|---|---|---|---|---|---|---|---|
| 1 | Organization name (Trust name) | text 3 to 120 | Now | not empty, trimmed; same name + city warns, does not block | Demo Education Trust | list, invoice billing name, notices | P2, P11, P23, P24 | Admin; owner corrects legal name in P2 | Yes | No (matched to certificate in flow 3) |
| 2 | City | text 2 to 60 | Now | not empty | Ahmedabad | list column [US-01-06], duplicate check | P2, P23 place of supply | Admin | Yes | No |
| 3 | Owner full name | text 2 to 80 | Now | letters, space, . ' - | Aarav Sharma | invite wording, owner Person record | flow 1, P2 | Admin until invite accepted, then owner | Yes | No |
| 4 | Owner mobile | +91, 10 digits, starts 6 to 9 | Now | format; same mobile on an earlier trial refuses a second trial [BR-23-09] | 98765 43210 | invite channel, sign-in identity, trial dedupe | flow 1, P23 | Platform support only after creation [USER R15] | Yes, with reason | Yes, by OTP at first sign-in |
| 4b | PAN of the Trust | 10 characters AAAAA9999A, upper case | Now (both paths) | format check; 4th letter shown against the chosen type as a warning only; same PAN on an earlier trial refuses a second trial [BR-23-09] | ABCTE1234F | one-trial rule, invoices, 80G, gateway KYC | P2, P20, P23, P61 | Owner until verified in flow 3; then platform support with reason | Yes | Proof (PAN card) uploaded in flow 3; no online PAN lookup decided |
| 5 | Owner email | email, max 254 | Not asked from admin. Required from the owner at first sign-in (Q2 answer) | email format | owner@demo-trust.example | email sign-in, invoices | flow 1, P23 | Owner | Yes | By link |
| 5b | Organization (billing) email | email, max 254 | Optional, can be added after creation (Q2 answer) | email format | accounts@demo-trust.example | invoices, payment notices | P23 | Owner, platform admin | Yes | By link |
| 6 | Plan | pick from catalogue | Now | plan exists and is active | Standard | entitlements, trial limits | P23 | Admin; owner via P23 | Yes | n/a |
| 7 | Module flags | on/off per module | Now (defaults from plan) | outside plan only with override | Fees on, Transport off | what the owner sees | all modules | Admin | Yes | n/a |
| 8 | Status at creation | Trial or Active | Now | Active only with a paid plan (Q4) | Trial | lifecycle | P23, lists | system/admin | Yes | n/a |
| 9 | Invite channels | SMS + WhatsApp [FL-01-04] | Fixed | n/a | | delivery | flow 1 | n/a | Yes (delivery log) | n/a |
| 10 | Invite validity | 7 days [SRS BR-02] | Fixed setting | n/a | | expiry | flow 1 | Resend gives new 7 days | Yes | n/a |
| 11 | Internal note | text max 500 | Optional | no student data | | support context | admin only | Admin | Yes | n/a |

System fields (not typed): organization id, created by, created at, separate storage folder per organization [SRS data rules], invoice series, trial start and end, last activity.

Screen rule (Q1 answer): the wizard may have as many screens as needed, and **every screen and every field shows a one-line "Why we ask" and, where it applies, "Used for"**. The line comes from the Why and Used later by columns above.

Deliberately not collected at the admin step: TAN, GSTIN, 12A/80G, registration number, addresses, bank, signatories, documents, workspace subdomain. Subdomain and white-label belong to Release 8 (P66); the SRS has an open question on one shared app with the school picked at login.

## 4. Data the organization supplies later (requirement fixed here so nothing is missed)

| Item | Format | Needed by | Source |
|---|---|---|---|
| Organization type: Public Trust, Society, Section 8 company | pick | legal profile, document list, gateway KYC | SRS glossary; Razorpay lists the same three [PRODUCT] |
| Registration number, authority, date | text; Gujarat public trusts register with the Charity Commissioner under the Bombay Public Trusts Act 1950; number format not published | P2, gateway KYC | [LAW, 2nd] |
| PAN | AAAAA9999A; 4th letter T = Trust, C = Company, A = AOP | trial dedupe, 80G, invoices, KYC | [LAW, 2nd] |
| 12A / 80G (and 10AC) | document | P61 donations, gateway KYC (Trust) | [SRS P61; PRODUCT Razorpay] |
| GSTIN of the Trust, if registered | 15 characters: state code 2, PAN 10, entity 1, Z, check | GST invoice "if given" | [SRS P23; 2nd] |
| Billing address and state | text; Gujarat code 24 | place of supply: CGST + SGST in same state, IGST otherwise | [2nd, tax adviser] |
| Registration documents (deed, certificate, incorporation + MOA/AOA) | PDF, JPG, PNG | P2 vault (5 fixed types), KYC | [SRS P2; PRODUCT Razorpay] |
| Authorised signatory proof: PAN, address proof, board resolution or POA | document | gateway KYC | [PRODUCT Razorpay] |
| Beneficial owner declaration (trust and Section 8 above 10%, society above 15%) | form | gateway KYC | [PRODUCT Razorpay] |
| Bank account and IFSC; cancelled cheque if bank verification fails | | P20 linked accounts | [SRS P20; PRODUCT] |
| Board resolution for bank signatory change | document | P65 | [SRS P65] |
| Logo, square PNG, at least 1024 px | image | P66 | [SRS P66] |
| DLT Principal Entity, header, templates (school SMS) | ids | P22, P29 | [SRS P22; LAW 2nd] |
| Data processing agreement acceptance | | DPDP s.8(2) | [LAW 2nd]; wording owner Q7 |

## 5. Downstream map

| Later flow or phase | Uses |
|---|---|
| Flow 1 invite, sign-in, workspace picker | owner mobile, organization name, status (Suspended blocks sign-in, screen 4) |
| P2 Trust profile and documents | name, city; admin sees completeness and "n of 5" documents |
| P3 School setup | organization id, plan school limit, module flags |
| P4 roles and scopes | owner is first Trust Owner |
| P11 Owner home | setup checklist |
| P20 payments | KYC documents reused |
| P22, P29 messaging | DLT ids, message credits |
| P23 billing | plan, trial, PAN and mobile dedupe, billing name, GSTIN, state, mandate |
| P61 compliance | PAN, 12A/80G |
| P65 approvals | signatories |
| P66 white label | logo, brand |
| Console reports (US-01-06) | list columns, usage counts |
| Activity log (US-01-11) | every create, edit, suspend, resend |

## 6. Documents checklist for this flow
No document is uploaded by the platform admin. The owner uploads in flow 3 (P2); the admin sees only completeness and a count out of 5 [SRS P2]. Size limit conflict (5 MB vs 10 MB) is Q8.

## 7. Statuses and lifecycle
Organization access status (decided 2026-10-09, Q6; the 2026-10-07 list had Past due, which now lives in the billing state): Draft (creation only), Trial, Active, Suspended, Closed. Billing state is a separate field, set by the system.

| Status | Meaning | Who can sign in |
|---|---|---|
| Draft | Wizard saved, not created; no invite, no trial | nobody (not yet an organization) |
| Trial | Created; trial limits apply [SRS P23] | all organization users |
| Active | Paid plan, first payment or mandate done | all |
| Suspended | Admin action. "Nobody in this organization can sign in until it is reactivated. Data is kept." [US-01-07] | none |
| Closed | Ended; data kept per retention rules | none |

Owner invite status is a separate field: Pending, Accepted, Expired, Cancelled; list column "invite pending" [US-01-06].
Billing states (P23, with Q6 rename): Trialing, Active, Past due (all sign in, banner), Read-only (fees and attendance still work), Payment hold (replaces SRS word Suspended), Cancelled. Comparable products keep subscription status separate from access: Stripe has trialing, active, past_due, unpaid, canceled, paused, incomplete [PRODUCT Stripe]; Chargebee has future, in_trial, active, non_renewing, paused, cancelled [PRODUCT Chargebee].

## 8. Business rules
1. One organization per Trust; schools are children (Platform → Organization → School) [USER].
2. Create is one action: organization record, storage folder, owner invite, audit event. If delivery fails, the organization still exists with invite state "Not delivered" and a Resend action.
3. A mobile may be owner of several organizations (workspace picker, screen 3), but a second trial is refused [BR-23-09].
4. Invite valid 7 days. Resend issues a new link and cancels the old one [SRS BR-02].
5. Owner mobile change after creation: platform support only, with a reason [USER R15].
6. Suspend and reactivate need a confirm dialog; both audited.
7. Plan or module change applies at once to new actions and deletes no data.
8. Without payment (trial ended or payment missed) actions are restricted per Q12; after payment the organization continues as it was, with no data lost or re-entered. The record is stored long-term (Q13). No delete in the console. Closed keeps data; erasure on request is a later flow (DPDP).
9. Every admin edit goes to the activity log.

## 9. Legal and compliance (India)
- DPDP Act 2023: platform is data processor, Trust is fiduciary. A processor may be engaged only under a valid contract (s.8(2)). The Act does not prescribe clauses. Security safeguards (Rule 6), breach notice (Rule 7). Liability stays with the fiduciary [LAW, 2nd]. The SRS lists the roles question as open (Q7).
- GST: 18% in sources; SAC unsettled (998431 vs 998314 and 998315); the educational-institution exemption does not clearly cover SaaS bought by a Trust; place of supply is the recipient's location; invoice number up to 16 characters, unique per financial year (INV/26-27/0412 complies, Rule 46); e-invoice threshold ₹5 crore with conflicting dates in sources; credit notes under s.34 [2nd]. All tax values are settings fixed by the company's tax adviser (Q3).
- Recurring payment: UPI Autopay needs extra authentication above ₹15,000 per debit. The ₹1 lakh relaxation (Dec 2023) names mutual funds, insurance and credit card bills, not education [2nd; read the RBI/NPCI circular]. Yearly plan amounts for a Trust will often exceed ₹15,000 (Q4).
- TRAI DLT: Principal Entity needs PAN, authorisation letter or board resolution, entity proof; approval about 1 to 7 days [2nd].
- Registration of the customer: public trusts (Charity Commissioner, Bombay Public Trusts Act 1950), societies (Societies Registration Act 1860), Section 8 companies (Companies Act; CIN is 21 characters with NPL in the company-type segment) [2nd].
- Gateway KYC (Razorpay): Trust = deed or gazette, registration certificate, PAN, bank, signatory PAN + address proof + POA, beneficial owner declaration, 12A/80G/10AC; Society = registration certificate, owner declaration above 15%, education affiliation may be asked; Section 8 = CKYC or incorporation certificate, CIN, MOA, AOA, board resolution [PRODUCT].

## 10. Edge cases

| Case | Behaviour |
|---|---|
| Same name and city exists | warn, link to existing, allow after confirm |
| Owner mobile already owner elsewhere | allowed; second trial refused with message |
| Owner already has a login (parent or staff) | invite adds Trust Owner role in a new workspace; no new Person |
| Invite expired | status Expired; Resend |
| Wrong mobile after creation | support-only change (R15); old invite cancelled; new sent |
| Change of owner | second owner invite (P4); until then support changes under R15 |
| SMS or WhatsApp fails | "Not delivered", retry; copyable link for admin is Q9 |
| Admin leaves the wizard midway | draft saved; resume after sign-in (Q5) |
| Long names | list truncates with full name on hover; invoice wraps |
| Many schools | schools created in P3; admin sees counts only |
| Suspended during trial | the 14-day clock stops and resumes on reactivation (Q11) |
| Support role tries to create | allowed or not is Q9 |

## 11. Sources
SRS (artifact GitBF4DzsJvRrTLDLiu3h5): US-01-05..08, FL-01-04, P2 US-02-01..13 and BR-02, P20, P22, P23, P29, P61, P65, P66, data rules. Project decisions: `docs/flows/_platform-console-later/requirements-map.md` (R1..R17). Web (secondary, confirm with a chartered accountant or lawyer): Razorpay business types and KYC documents; Stripe subscription statuses (docs.stripe.com/billing/subscriptions/overview); Chargebee subscription states; GST Rule 46 and s.34; RBI/NPCI UPI Autopay circular Dec 2023; DPDP Act s.8(2), Rules 6 and 7; TRAI DLT onboarding; PAN, GSTIN and CIN structure pages.

## 12. Open questions (2026-10-09)

| Q | Question | Status |
|---|---|---|
| Q4b | ANSWERED 2026-10-09: 14-day refund. Full refund if the Trust cancels within 14 days of its first payment or a renewal; after that no cash refund; a plan downgrade becomes credit. Legal adviser writes the wording. | Answered |
| Q12 | ANSWERED 2026-10-09: (a) block every action when unpaid; sign-in and the pay screen stay. Only the owner can request a data export while blocked. Overrides the SRS read-only rule. | Answered |
| Q14 | ANSWERED 2026-10-09: both paths. (A) Self sign-up: the client signs in with phone OTP and creates their own organization as its owner. (B) Platform admin can also create an organization on behalf of a client (assisted sign-up). | Answered |
| Q15 | ANSWERED 2026-10-09: PAN is required while onboarding the organization, on both paths. It feeds the one-trial rule with the owner mobile (BR-23-09). | Answered |
| Q9b | ANSWERED 2026-10-09: yes, the console can copy the invite link when delivery fails (path B). | Answered |
| Q13 | ANSWERED 2026-10-09: keep the organization record and data for 1 year after it stops paying or is Closed. Legal adviser to confirm against DPDP retention and school record duties. | Answered |
| Q9 | ANSWERED 2026-10-09: the client creates the organization by default. A person who signs in as a client becomes admin and owner of the new organization, then invites others, who can sign in only after accepting. Left over: may the admin console copy an invite link when delivery fails? See Q14. | Answered |
| Q11 | ANSWERED 2026-10-09: yes, the trial clock stops while the organization is Suspended and resumes on reactivation. | Answered |
| Q10 | ANSWERED 2026-10-09: a draft is kept 1 year. The phone number is verified first (OTP); anyone who verifies the same number again gets their draft back and continues where they left. Drafts belong to the verified number. | Answered |

## 13. Decisions log (user answers 2026-10-09, with research)

Later the same day the user confirmed: (1) the free 14-day trial is offered; (2) the organization record is created when the client is onboarded and is stored in the database for a long time; (3) without payment, actions must be restricted, and once paid the organization continues exactly as it was, nothing lost. Q12: block every action when unpaid, export by owner only. Q13: keep 1 year. Q9 and Q10: client self sign-up with phone OTP, draft kept 1 year. Q11: trial clock stops on suspend.

| Q | Decision | Source and reasoning |
|---|---|---|
| Q1 | The wizard may have more screens. Every screen and field shows "Why we ask". Admin still collects only the minimum in section 3; legal identity is collected from the owner in flow 3. | User. DPDP s.6 collect only what is needed now [2nd]. |
| Q2 | Owner email is required at the owner's first sign-in (not asked from the admin). Organization billing email is optional and can be added after creation. | User. |
| Q3 | Tax is built as settings, not fixed values: GST rate, SAC code, exemption flag and e-invoice flag are versioned with an effective date, and each invoice stores the values used. Customer GSTIN and state are captured from the owner (flow 3), so the system picks CGST + SGST (same state, Gujarat code 24) or IGST (other state). Values are confirmed by the company's chartered accountant before billing goes live. How others do it: SaaS vendors capture the customer GSTIN and state at signup, validate it and compute tax type from the states [2nd: india-briefing, incorpx, ledgers.cloud]. Sources agree on 18% and recipient-location place of supply for B2B; they disagree on the SAC code (998431, 9983, 9973/9984 all appear), so no code is fixed here. | Research [2nd]. |
| Q4 | Trial is offered only if the admin or owner chooses the 14-day trial. **Recommended: no money and no mandate up front.** Reasons: (a) the 2023 consumer dark-pattern guidelines list as a "subscription trap" forcing payment details or auto-debit authorisation to get a free subscription, and a trial that converts to paid without prior notice [2nd: mondaq, vikaspedia]. They apply to sellers offering services in India; whether they cover B2B sales to a Trust is for the legal adviser. (b) RBI card e-mandate rules: pre-debit notice at least 24 hours before each debit, the cardholder can opt out or withdraw the mandate at any time, and the bank may not charge for the facility [RBI notification 11668]. (c) Sources disagree on authentication limits (₹2,000 in 2019, ₹15,000 later), so check the current RBI text. At day 14 the owner chooses a plan and pays or sets a mandate; with no choice the trial ends and the organization goes read-only per P23. One trial per PAN and owner mobile [SRS BR-23-09]. Trial days and limits stay settings (default 14). | User + research. Refund is Q4b. |
| Q5 | Save draft is in. The admin can leave and, after signing in again, resume with the same details. A draft sends no invite and starts no trial. | User. Details in Q10. |
| Q6 | Two separate fields with separate words. **Organization access** (set by the platform admin): Trial, Active, **Suspended** (a manual platform hold, nobody signs in), Closed. **Billing state** (set by the system from payments, P23): Trialing, Active, Past due, Read-only, **Payment hold** (replaces the SRS word "Suspended" for the billing state, after the Read-only grace days), Cancelled. So "Suspended" always means a person at the platform chose to block access; "Payment hold" always means billing. A Payment hold needs a matching change in P23. Draft is a creation state of an organization, not an access state. | User asked for separate definitions. Stripe and Chargebee also keep subscription status apart from account state [PRODUCT]. |
| Q7 | The platform company supplies the data processing agreement; the owner accepts it online. This is the common practice: the vendor is processor, the customer is controller and signs the vendor's standard agreement, often with a click or e-signature at signup [2nd: complydog, vendor DPA pages]. In this product: accepted by the owner in flow 3 (Trust setup), with name, time, device and agreement version recorded; a new version asks again. DPDP s.8(2) needs a valid contract but prescribes no clauses [2nd]. **Wording is written by the company's legal adviser, not by design.** | Research [2nd]. |
| Q8 | Standard limit: **5 MB per document, PDF, JPG or PNG, not password-protected**; photos 2 MB. This matches the SRS data rules and Razorpay Payroll KYC; DigiLocker allows 10 MB; Razorpay partner onboarding allows only 4 MB images and 2 MB PDFs, so files sent to a gateway may need resizing [2nd]. The "10 MB" in P2 is replaced by 5 MB. | User chose a standard limit; sources above. |

## 14. Two paths (decided 2026-10-09, Q9 and Q14)
**Path A: self sign-up (default).** New mobile number, OTP verified, then "Start your Trust": organization name, city, owner name, owner email (required at this sign-in, Q2), plan choice with the 14-day free trial, module defaults, summary. The signer becomes owner and admin. Draft saved after the OTP step, kept 1 year, tied to the verified number (Q10). On finish: organization created in Trial, owner lands in flow 3 (Trust setup). Others are invited later by the owner and sign in only after accepting (flow 1 invite screens).
**Path B: admin-assisted (platform console, NOT part of the client design).** Corrected 2026-10-09 on the user's feedback: this work is the client side only. The platform console already exists in the demo artifact (P01 Organizations table with "Create organization" drawer: Trust name, city, owner name, owner mobile, plan; suspend and reactivate). Path B is therefore drawn later in the platform console flow, in the artifact's own style, and not as a re-label of the school app. The five console screen docs were moved to `docs/_platform-console-later/`. Both paths create the same Organization record and audit event.
**Client side only, this flow:** Path A screens 1-8, 14 blocked-until-payment, and static error states. Inviting other people (Governance members, roles, access levels, branch access, invite pending, resend, make owner) is client-side flow 3 (artifact P02 "Governance members" with the "Invite member" drawer and the Access levels card). Flow 3 must follow that layout.
**Changes elsewhere:** flow 1 screen 1/2 needs a "new number, start your Trust" branch; P23 gets "Payment hold" and the 14-day refund rule; P2 limit becomes 5 MB.

## 15. Plans, features, extra charges (added 2026-10-09 on the user's request)
The user asked for: features shown per plan, real Indian pricing (estimates for now), optional features, and extra charges. **Every price here is an estimate and a setting; the final price list is the user's decision (SRS open question on pricing unit and minimum).** Screens show an "Estimate" tag. All prices are without GST.

Market benchmark (secondary, vendor claims, not verified): Indian school ERPs list about ₹50 to ₹400 per student per year; example ranges ₹60 to ₹144 (monthly tiers), ₹120 to ₹240 (module-based) and ₹50 flat "everything included". Per-student cost falls as enrolment grows. Many vendors charge extra for apps, migration, training, SMS and biometric. One vendor bundles 2,000 to 10,000 WhatsApp or SMS credits into price tiers. A GPS data SIM costs about ₹200 to ₹300 per vehicle per month before hardware. Sources: eschoolapp.in pricing guide, goodfirms Vidhya Aahvan, Devryon comparison, codingclave cost guide, entab and studybase transport pages, indiamart listings.

| Plan (estimate, per student per year) | Features included (setting, estimate) |
|---|---|
| Starter ₹100 | Students and admissions, attendance, fee collection with receipts, circulars to parents |
| Standard ₹200 | Everything in Starter, plus exams and report cards, timetable and substitutions, homework, parent and teacher apps, online fee payment |
| Plus ₹400 | Everything in Standard, plus transport routes, staff payroll and leave, reports across schools, priority support |

| Optional feature (extra charge, estimate) | Unit |
|---|---|
| Message credits pack: 5,000 WhatsApp or SMS messages, ₹3,500 | per pack, used until finished; beyond credits billed at the rate on screen |
| Live bus tracking: ₹400 per bus per month | per bus; hardware not included |
| White-label parent app (school name and logo): ₹30,000 per year | per organization; store fees separate (SRS open question) |
| Data migration and training: ₹15,000 | one time |

Other charges shown as notes, not prices: GST (rate is a setting, Q3); payment gateway fees (charged by the gateway); DLT registration fees (paid to the telecom operator). Mapping of modules to plans follows the SRS module flags; the exact split is a setting and is not fixed by the SRS.
Rules: nothing is charged in the 14-day trial; add-ons can change after the trial starts and apply from the next bill; the plan screen and the add-ons screen are separate wizard steps (5 steps: Trust, Owner, Plan, Add-ons, Review).

## 16. API contract (built; types in `src/api/dto/onboarding.ts`, endpoints in `src/api/endpoints/onboarding.ts`, mock in `src/mock/handlers/{onboarding,billing}.ts`)
Errors use `{ code, message, fields?, details? }` (see `docs/rules/2-api-and-mock.md`). The `/onboarding` calls carry the token of the **verified number** (`Authorization: Bearer <token>`), not a sign-in token. It is valid 12 hours (`SIGNUP_ENDED` 401 afterwards). Only the last call returns a sign-in token.

| Method and path | Body → response | Errors (code, status) |
|---|---|---|
| POST `/onboarding/otp/request` | `{ mobile }` → `OtpChallengeDto` | `HAS_WORKSPACE` 409 (number already has a workspace), `OTP_BLOCKED` 423, `TOO_MANY_REQUESTS` 429, validation 400 |
| POST `/onboarding/otp/resend` | `{ challengeId }` → `OtpChallengeDto` | `RESEND_TOO_SOON` 429, `CHALLENGE_NOT_FOUND` 400 |
| POST `/onboarding/otp/verify` | `{ challengeId, otp }` → `SignupVerifyResult` (`token`, `mobile`, `maskedMobile`, `draft`, `draftExpired`) | `OTP_INVALID` 400, `OTP_EXPIRED` 400, `OTP_BLOCKED` 423 |
| GET `/onboarding/catalog` | → `CatalogDto` (plans, add-ons, `trialDays`); prices are settings, never typed on screens | |
| GET `/onboarding/check-name?name&city` | → `{ exists }` (same name and city, case-insensitive) | |
| GET `/onboarding/trial-check?pan` | → `{ eligible }` (false when an organization with this PAN exists) | validation 400 |
| GET · PUT · DELETE `/onboarding/draft` | → `DraftDto` or null · `{ step, data }` → `DraftDto` · → `{ ok }` | `SIGNUP_ENDED` 401 |
| POST `/onboarding/organizations` | `{ data: OnboardingData, acceptedTerms }` → `CreateOrganizationResult` (`token`, `session`, `organization { name, trialEndsOn, trial }`) | `TERMS_REQUIRED` 400, `EMAIL_IN_USE` 400 (field `ownerEmail`), `HAS_WORKSPACE` 409, `PLAN_UNKNOWN` 400, validation 400, `SIGNUP_ENDED` 401 |
| POST `/billing/data-export` | (session token) → `{ requestedAt }` | `OWNER_ONLY` 403 |

Server rules in the mock: OTP rules are the same as flow 1 (shared code: `checkOtp`, `refreshOtp`, `assertNotBlocked` in `src/mock/services.ts`). A draft belongs to the verified number, is kept 1 year and is removed when the number is verified after that (`draftExpired: true`). Creating the organization makes the person, the organization (status Trial, email sign-in off), the Trustee · Owner assignment, accepts the current privacy notice, deletes the draft and the verified-number token, writes the audit event and queues a welcome SMS and email. Trial = 14 days when no organization has this PAN; otherwise `trial: false` and the workspace is blocked until payment. A workspace whose trial ended unpaid has `billingBlock` in the session, and `nextAuthPath` sends everyone in it to `/payment-needed`.

## 17. Built on 2026-10-17: screens, decisions, differences, open points
Screens: 1 Start `/start`, 1b code `/start/otp` (reuses the sign-in code card), 2 Resume `/start/resume`, 3 Trust `/start/trust`, 4 Owner `/start/owner`, 5 Plan `/start/plan`, 6 Add-ons `/start/add-ons`, 7 Review `/start/review`, 8 Welcome `/start/welcome`, 14 Payment needed `/payment-needed`. Screen 15 (error states) is built as the error states inside screens 1, 3, 4, 6 and 7.

Decisions made while building:
1. The wizard keeps its data in the Redux store (`onboarding` slice, saved in the browser) and sends it to the server as a draft on every Next and on Save draft, so a refresh or a new browser continues where the person left.
2. Pricing is calculated in `src/domain/pricing.ts` from the catalogue (plan price x students, add-ons, per-bus add-on x buses x 12 months). All amounts are without GST and carry the "Estimate" tag.
3. One free trial is decided by PAN only. A mobile that already owns a workspace cannot start sign-up at all (screen 1 says so), which covers the "same mobile" half of BR-23-09.
4. Welcome says "Continue setup" and opens Home, because Trust setup is flow 3.
5. Demo numbers: 98250 90001 has a saved draft at step 3, 98250 90002 has a draft older than 1 year, 98250 80004 (Jaydeep Bhatt, owner) and 98250 80005 (Kavita Rao, Principal) belong to an organization whose trial ended unpaid (blocked view for owner and for others).

Differences from the Release 8 artifact and from the screen docs (told to the user):
- Screen 3 doc says the duplicate-name warning links to the existing organization. The app does **not** link: that would show another customer's record to a stranger. The warning is shown and the button changes to "Continue anyway".
- Screen 6 adds a **Number of buses** field when Live bus tracking is ticked, because the add-on is priced per bus per month (section 15) and the total cannot be estimated without it.

**Open points for the user (also in PROJECT_STATE.md):**
- **Pay now has no pay screen yet.** Screen 14 sends the owner to a pay screen that belongs to billing (SRS phase 23), which is not in any built flow. Today "Pay now" shows a message only. Also, a Trust whose PAN already had a trial can sign up but lands blocked on "Payment is needed" with no way to pay. Decide which flow builds the pay screen (the menu item "Subscription and billing" currently points at flow 2).
- **Terms of use text** does not exist. The Review checkbox names it but only the Privacy notice opens. Legal wording is needed.

## 18. Billing redesign, 2026-10-17 (supersedes sections 15 to 17 where they differ)
The Trust is the customer; the School is billed. See `docs/reference/billing-model.md`.
- **Sign-up is 3 steps:** Trust, Owner, Review (`/start/trust`, `/start/owner`, `/start/review`). Screens 5 (Plan) and 6 (Add-ons and price) and their pages were removed. The draft keeps steps 1 to 3 only.
- **Nothing is priced or paid at sign-up.** Review has a "Plan and free trial" note; Welcome says the free trial starts on the day the first school goes Live.
- **Free trial:** one per Trust, decided by PAN (`GET /onboarding/trial-check?pan` now returns `{ eligible, trialDays }`). The 14 days run on the first school, from the day it goes Live.
- **Removed:** `GET /onboarding/catalog` (now `GET /billing/catalog`), `PLAN_UNKNOWN` at sign-up, `src/domain/pricing.ts`, plan and bus fields in `OnboardingData`. `CreateOrganizationResult.organization` is `{ name, trialAvailable, trialDays }`.
- **Blocked workspace:** `billingBlock` is per school now. A school whose subscription ended opens `/payment-needed` ("<School> is on hold"); the Trust workspace stays open so an Owner can pay. `POST /billing/data-export` is unchanged.
- Section 15 (plans per student, Starter, Standard, Plus) is **replaced** by the slab plans of the billing model (up to 500 students, up to 1,000 students, Enterprise); there are no plan-wise features, extras are add-ons.
- The open point "Pay now has no pay screen" is closed: Pay is `/trust/billing/pay/:schoolId` (flow 4 screen 16).
