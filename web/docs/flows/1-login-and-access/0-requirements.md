# Flow 1: Login and access, requirements brief

Status: complete 2026-10-09. All open questions answered (section 11).
SRS base: Phase 1 (US-01-01 to 04, US-01-14, FL-01-01 to 03, FR-01-03 to 07, BR-01-01/02/05/07/08).
Downstream SRS checked: phases 2, 4, 6, 11, 12, 21, 23, 24, 25, 32, 34, 35, 41, 43, 46, 52, 54, 56, 60, 61, 66.

## 1. Purpose and roles
Every person enters the product through this flow, then lands in exactly one workspace (organization + school + role + scope).
- School side: Trustee (all levels), Principal and leaders, all staff with app login, Teacher, Driver and Attendant, Parent, Student (from the starting class, Phase 34).
- Platform side: Platform admin, Support, Finance (separate console entry).
- System: OTP, rate limits, sessions, new-device alerts, activity log.

## 2. Upstream (must exist before sign-in works)
| Needed | Created in | Notes |
|---|---|---|
| Person with a unique mobile number | Flow 2 (owner), flow 3 (trustees), Phase 4 (principal), Phase 6 (staff), Phase 12 (guardians), Phase 34 (student login) | BR-01-02: one mobile = one person = one login |
| Active role assignment with scope and dates | the same flows | BR-01-08: no access outside its dates |
| Organization status (Trial, Active, Suspended) | Flow 2 | BR-01-05 |
| Pending invite (7-day validity) | Flow 2, flow 3, Phase 6 | US-02-06 |
| Organization setting: email sign-in on/off | Flow 3 settings | US-01-02 |
| Designation "app login" flag | Phase 5 | BR-06-06: No-login staff never get an invite |
| Platform team accounts | Platform setup (seeded) | Console only |

## 3. Data collected or created by this flow
Full field table in section 9. Summary:
- Sign-in identity: mobile number, OTP challenge, optional email + password.
- Session and device record: device, platform, app version, city, push token, first seen, last active.
- Workspace choice (last used workspace per person).
- Consent records: privacy notice acceptance (every person) and the parent notice (Phase 24).
- Security events for the activity log: sign-in, failed OTP, lock, new device, sign-out, log out everywhere, workspace switch.

## 4. Downstream: who uses this data later
| Data | Used by | How |
|---|---|---|
| Registered mobile | Phase 21, 25, 41, 42, 48, 49, 52, 53 (approval OTP); 23 (cancel with OTP); 43, 54, 60 (parent OTP for pickup and outing) | Every OTP confirmation goes to the registered mobile, so the mobile must stay current and verified |
| Session + device | Phase 25 (idle lock before money figures), 32 (teacher session rules), 34 (student one device), 35 (first punch from a new device flagged), 46 (driver 30-day session), 21 (approval actions store the device) | Device id, platform, app version, push token, last seen |
| Push token + language | Phase 1 notification service, 24, 26, 29, 38 (alerts) | Push is the first channel (US-01-13) |
| Consent records | Phase 24 (parent notice, re-ask on new version), 34 (student login consent), 12 / 61 (Aadhaar, APAAR) | Version, date, time, method, device |
| Workspace list and switch | Phase 4 (principal handover ends sessions), 6 (Left ends sessions), 11 (support access), 21 (maker can't approve in another workspace), 62 (reports by workspace) | Active assignments only |
| Security events | Activity log (US-01-11), support view, DPDP breach handling (Rule 7) | Insert only, kept at least 1 year (DPDP Rule 6) |
| Organization status | Phase 23 (Suspended: only the Owner can sign in to pay or export; Read-only state) | Changes what sign-in allows |

## 5. Documents checklist
No documents are uploaded in this flow. The documents that later flows need (trust deed, PAN, 12AB, 80G and others) are collected in flows 2-3.

## 6. Rules, limits and lifecycle (source-backed)
| Rule | Value | Source |
|---|---|---|
| Mobile format | 10 digits, first digit 6-9; strip +91 or 0 | SRS Phase 1 validation |
| OTP | 6 digits, valid 5 min, max 5 wrong tries then 15 min block (configurable) | US-01-01, FR-01-05 |
| OTP requests | max 5 per number per hour; resend after 30 s by SMS + WhatsApp | FL-01-01 A3, E4 |
| OTP sending | always immediate, ignores quiet hours | BR-01-07 |
| SMS | DLT-registered template id and sender id; links in SMS must be whitelisted (TRAI CTA rule) | US-01-13, TRAI direction 20-08-2024 |
| Unknown number | no OTP sent; message shown | US-01-01 |
| Password (optional web) | min 8, a letter and a number; 5 wrong = lock (15 min) | US-01-02 |
| Session idle | web 12 h, mobile 30 days (configurable) | US-01-04 |
| Log out everywhere | other sessions end within 1 minute | US-01-04 |
| New device | alert to registered mobile: device, city, time | US-01-04 |
| Workspace | only active assignments within dates; one = skip chooser; switch without OTP | US-01-03 |
| Suspended organization | no entry; other active workspaces still usable | US-01-07 |
| Invite | valid 7 days; expired, revoked, already accepted states; only the invited mobile can accept | US-02-06 |
| Session ends at once when | member removed (FR-02-14), principal replaced (FR-04-05), staff Left or app access off (FR-06-12, US-06-04), student login ends (FR-34-14) | |
| Console | non-admins get "Page not found" | US-01-06 |
| Activity log | sign-in, switch and session events written; nobody can edit them | FL-01-01 step 8, BR-01-04 |
| Log retention | at least 1 year | DPDP Rules 2025, Rule 6(1)(e) |

Statuses:
- Person: Invited, Active, No login, Left.
- Session: Active, Signed out, Expired, Ended by admin.
- Invite: Pending, Accepted, Expired, Revoked.

## 7. Legal and compliance (India)
- **DPDP Act 2023 + Rules 2025 (notified 13 Nov 2025; most rules apply from 13 May 2027):**
  - A notice is shown before consent, and its version is stored.
  - Verifiable parental consent for a child's data (Rule 10). The parent's identity can be checked against "reliable details" the organization already holds, here the guardian mobile registered by the school.
  - Logs are kept for 1 year (Rule 6).
  - Breach: tell the Board without delay and send a detailed report within 72 hours (Rule 7).
- **TRAI DLT:** OTP SMS goes through registered headers and templates; any URL in an SMS must be whitelisted.
- **Card and bank data never stored** (FR-20-16), so no payment data is touched in this flow.

## 8. Edge cases
- One mobile shared by parent and child (Phase 34: "Who is using the app?").
- A person in two organizations (BR-02-07): the workspace list mixes organizations; the chooser must show the organization name.
- One organization suspended, another active.
- Role ends while signed in (FL-01-02 E1).
- Invite went to a wrong number: the admin corrects it and the old link stops working (US-02-02).
- Lost phone: log out everywhere from another device; the office changes the number (FL-01-03 E1).
- Guardian blocked from app access by the school (custody case, US-24-04): the number cannot sign in.
- Subscription Suspended (Phase 23): only the Owner can sign in, to pay or export.
- SMS not delivered: resend by WhatsApp; delivery status stored.
- Staff with no smartphone or no login designation: never invited; the sign-in screen shows the no-account message.

## 9. Field table
| Field | Type / format | Required | Validation | Example | Why | Later users | Edit | Audited | Verified |
|---|---|---|---|---|---|---|---|---|---|
| Mobile number | 10 digits, stored +91 | now | 6-9 start, unique per person | 98250 41234 | identity, OTP | all OTP flows | person cannot; office (staff/guardian), owner (members), platform admin (owner before acceptance) | yes, old + new | by OTP |
| OTP challenge | 6 digits, hashed | now | 5 min, 5 tries | - | proof of mobile | - | system | attempts logged | - |
| Email | email | optional | format; verified before use | accounts@demo.edu.in | web email sign-in, email notifications | US-01-13 email channel | person | yes | email link |
| Password | hash only | optional | policy above | - | web email sign-in | - | person | change logged, value never | - |
| Session | id, status, started, last active, ended reason | now | idle limits | - | stay signed in, revoke | Phases 4, 6, 25, 32, 34 | system / person / admin | yes | - |
| Device | name, platform, OS, app version, device id | now | - | Redmi Note 13, Android 15 | new-device alert, devices list | 21, 25, 34, 35, 46 | system | yes | - |
| City (from IP) | text | now | - | Ahmedabad | alert text, devices list | - | system | - | - |
| Push token | text | when the app allows | - | - | first notification channel | all alerts | system | - | - |
| Notification permission | granted / denied | asked once | - | - | delivery | 32 | person (phone settings) | - | - |
| Last used workspace | assignment id | now | must be active | - | open the right workspace | profile switcher | system | switch logged | - |
| Preferred language | English (Gujarati later) | stored default English | - | English | messages and screens | US-01-14, 24 | person | yes | - |
| Privacy notice consent | notice version, language, accepted at, device, method | now (first sign-in) | re-ask on a new version | v1.0 | DPDP notice and consent | 24, 34, 61 | person (withdraw) | yes | OTP on registered mobile |
| Security event | type, time, device, city, result | now | insert only | "OTP blocked" | activity log, breach handling | US-01-11, DPDP Rule 6 / 7 | nobody | is the log | - |

## 10. Screens this brief maps to
Docs 1-15 stay, updated for the answers below. New screens:
| No | Screen | From |
|---|---|---|
| 16 | Who is using the app? (shared parent / student number) | Q3 |
| 17 | Privacy notice (first sign-in, every role; re-asked on a new version) | Q6 |
| 18 | App unlock (phone lock, fresh OTP fallback) | Q2 |
| 19 | Console authenticator setup (QR, code check, backup codes) | Q5 |
Removed: the "Remember this device" checkbox on screen 1 (Q1).

## 11. Open questions (all answered 2026-10-09)
| # | Question | Answer |
|---|---|---|
| Q1 | Session rules (SRS conflict between P1, P24, P32) | Phase 1 rule for every app: idle sign-out web 12 h, mobile 30 days; several devices allowed; no "Remember this device" checkbox. FR-24-01 and FR-32-01 follow this rule. |
| Q2 | App lock (P25, P34, P54) | Phone lock (fingerprint, face or screen lock). If the phone has no lock, a fresh OTP. No app PIN. Used for: Management app money figures after 15 min idle, the parent side of a shared number, outing approvals. |
| Q3 | Student sign-in (P34) | Mobile + OTP, the student's own number or a parent's number. A shared number shows "Who is using the app?"; the parent side needs the phone lock from Q2. |
| Q4 | Unregistered number | Message only: "No active account uses this number. Check it, or contact your school office to add it." Self-serve Trust sign-up link stays. No request form. |
| Q5 | Console second step | Authenticator app (TOTP) by default, SMS OTP as fallback, 10 one-time backup codes. Set up at the first console sign-in. |
| Q6 | Privacy notice | Every role at first sign-in; re-asked when the version changes. Parents also give the child-data consent (screen 13). |
| Q7 | Owner lost phone | Only platform support changes an Owner's mobile, through a support ticket with identity checks; logged. Feeds the platform console flows. |
| Q8 | Legal wording | Design with OTP on the school-registered guardian mobile (DPDP Rule 10 "reliable details"). Consent text is marked "Draft: legal review pending" until a legal adviser confirms it. |

## 12. Sources
- SRS v0.1 (3 Oct 2026), phases listed at the top.
- DPDP Rules 2025, Rule 6 (dpdpa.com/dpdparules/rule6.html), Rule 10 (dpdp.myndsolution.com wiki), Rule 7 summaries (lawrbit.com).
- TRAI direction 20-08-2024 on CTA whitelisting (trai.gov.in).
- Patterns: Android SMS Retriever and the WebOTP format for OTP autofill; phone-first sign-in common in Indian school apps.

## 13. API contract (built; types in `src/api/dto/auth.ts`, endpoints in `src/api/endpoints/auth.ts`, mock in `src/mock/handlers/`)
Errors use `{ code, message, fields?, details? }` (see `docs/rules/2-api-and-mock.md`). Token: `Authorization: Bearer <token>`.

| Method and path | Body → response | Errors (code, status) |
|---|---|---|
| POST `/auth/otp/request` | `{ mobile }` → `OtpChallengeDto` | `NO_ACCOUNT` 404, `OTP_BLOCKED` 423, `TOO_MANY_REQUESTS` 429, validation 400 |
| POST `/auth/otp/resend` | `{ challengeId }` → `OtpChallengeDto` | `RESEND_TOO_SOON` 429, `TOO_MANY_REQUESTS` 429, `CHALLENGE_NOT_FOUND` 400 |
| POST `/auth/otp/verify` | `{ challengeId, otp }` → `AuthResult` | `OTP_INVALID` 400 (`triesLeft`), `OTP_EXPIRED` 400, `OTP_BLOCKED` 423 |
| POST `/auth/email/sign-in` | `{ email, password }` → `AuthResult` | `WRONG_CREDENTIALS` 401, `ACCOUNT_LOCKED` 423, `EMAIL_SIGN_IN_OFF` 403 |
| POST `/auth/password/forgot` | `{ email }` → `{ sent: true }` (always, so accounts cannot be probed) | |
| GET `/auth/password/reset/:token` | → `{ valid, reason? }` | |
| POST `/auth/password/reset` | `{ token, password }` → `{ ok }` | `RESET_LINK_INVALID` 410, validation 400 |
| GET `/auth/invites/:token` | → `InviteDto` (`valid, expired, revoked, accepted`) | `NOT_FOUND` 404 |
| POST `/auth/invites/:token/start` | → `OtpChallengeDto` (code goes to the invited number only) | `INVITE_NOT_VALID` 410 |
| GET `/auth/session` | → `SessionDto` | `SESSION_ENDED` / `UNAUTHORIZED` 401 |
| POST `/auth/session/workspace` | `{ workspaceId }` → `SessionDto` | `NOT_YOUR_WORKSPACE` 403, `ACCESS_PAUSED` 403 |
| POST `/auth/profile` | `{ profileId }` → `SessionDto` (shared number) | `LOGIN_PAUSED` 403 |
| POST `/auth/privacy/accept` | `{ version }` → `SessionDto` | `NOTICE_VERSION` 400 |
| POST `/auth/consent` · `/auth/consent/decline` | `{ purposes }` → `SessionDto` · → `{ ok }` | validation 400 |
| POST `/auth/sign-out` | → `{ ok }` (this device only) | |
| GET `/auth/devices` · DELETE `/auth/devices/:id` · POST `/auth/devices/sign-out-others` | → `DeviceDto[]` · `{ ok }` · `{ ended }` | |
| POST `/console/auth/sign-in` | `{ email, password }` → `ConsoleChallengeDto` | `WRONG_CREDENTIALS` 401, `ACCOUNT_LOCKED` 423 |
| POST `/console/auth/sms-fallback` | `{ challengeId }` → `{ maskedMobile }` | `CHALLENGE_NOT_FOUND` 400 |
| POST `/console/auth/two-step` | `{ challengeId, method, code }` → `AuthResult` | `CODE_INVALID` 400, `ACCOUNT_LOCKED` 423 |
| POST `/console/auth/setup/start` · `/verify` · `/complete` | secret and `otpauthUrl` · backup codes · `AuthResult` | `SETUP_NOT_STARTED`, `SETUP_NOT_DONE` 400 |

Decisions made while building (2026-10-17): the email sign-in link is always shown on the sign-in screen (the server answers `EMAIL_SIGN_IN_OFF` when the organization has it off); the QR image in console setup is a placeholder, the key under it is real; screen 18 (App unlock) waits for the phone apps.
