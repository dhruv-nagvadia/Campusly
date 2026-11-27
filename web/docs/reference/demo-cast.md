# Demo cast (single source for every name in the app)

Organization: Demo Education Trust. School: Demo School Bopal (code BOP), Ahmedabad. Academic year 2026-27. The same cast feeds the seed data (`src/mock/seed.ts`), the screens, the tests and the docs. Changing a name needs the user's yes; names may be swapped later (user, 2026-10-17) because they are only data.

| Role (workspace) | Person | Initials | Designation / level | Code | Demo mobile |
|---|---|---|---|---|---|
| Platform admin | Nikhil Verma | NV | Platform admin | - | 98250 10001 |
| Platform support | Sana Qureshi | SQ | Support | - | 98250 10002 |
| Trustee, Owner | Harish Patel | HP | Trustee · Owner | - | 98250 20001 |
| Trustee, Full access | Priya Nair | PN | Trustee · Full access | - | 98250 20002 |
| Trustee, Approver | Anil Kumar | AK | Trustee · Approver | - | 98250 20003 |
| Trustee, View only | Meena Shah | MS | Trustee · View only | - | 98250 20004 |
| Principal | Kiran Desai | KD | Principal | BOP-0001 | 98250 30001 |
| Vice principal | Sunita Mehta | SM | Vice Principal | BOP-0002 | 98250 30002 |
| Administrative Officer | Rohan Patel | RP | Administrative Officer | BOP-0003 | 98250 40001 |
| Admission Counsellor | Neha Shah | NS | Admission Counsellor | BOP-0004 | 98250 40002 |
| Receptionist | Karan Trivedi | KT | Receptionist | BOP-0005 | 98250 40003 |
| Accountant | Rakesh Shah | RS | Accountant | BOP-0006 | 98250 40004 |
| Cashier | Hiral Modi | HM | Cashier | BOP-0007 | 98250 40005 |
| Class teacher (5-A) | Isha Menon | IM | PGT Teacher | BOP-0014 | 98250 50001 |
| Librarian | Meera Joshi | MJ | Librarian | BOP-0035 | 98250 60001 |
| Driver | Suresh Rana | SR | Driver | BOP-0031 | 98250 60002 |
| Security guard | Mahesh Parmar | MP | Security Guard (no login) | BOP-0048 | - |
| Parent (of Aarav) | Nirav Sharma | NS | Father | - | 98250 70001 |
| Student | Aarav Sharma | AS | Class 5-A, roll 12 | BOP/26/0412 | via parent |

| Parent (of the Class 9-A student at roll 12) | Ritu Bhansali | RB | Mother | - | 98250 70099 |

Results demo (Flow 15c-1, `seedResultsDemo`, part of `buildSeed()` since DB version 44): the primary guardian of the family of the Class 9-A student at roll 12 becomes Ritu Bhansali (the surname of that family becomes Bhansali) and gets a Parent login and a Student login, so a parent sees a published result without any setup. Nirav Sharma and his Class 2 child Aarav are not touched.

Kiran Desai holds two workspaces (Principal at Demo School Bopal and Trustee · Full access at Demo Education Trust): the person for "Choose a workspace". Kiran also has an email login (`kiran.desai@demo-school.example`). Demo password for every email account: `Demo@12345`.

## Edge accounts used by the sign-in flow and its tests
| Person | Mobile | Purpose |
|---|---|---|
| Bhavesh Pandya | 98250 80001 | Only workspace is in a suspended organization (Sample Vidya Society): "Access is paused" |
| Hetal Trivedi | 98250 80002 | One active and one suspended workspace: paused card on "Choose a workspace" |
| Dev Parekh | 98250 80003 | Status Left: cannot sign in |
| Nirav Sharma | 98250 70001 | Parent of Aarav and (in the seed) also a student login on the same number: "Who is using the app?" |
| Ritu Bhansali | 98250 70099 | Parent of a Class 9-A child (and a student login on the same number): the demo parent with a published result (Flow 15c-1) |
| Nikhil Verma | 98250 10001 | Platform admin with an authenticator (console) |
| Sana Qureshi | 98250 10002 | Platform support without an authenticator yet (console setup) |

Invites: `inv_valid` (Karan Trivedi, invited by Kiran Desai), `inv_expired`, `inv_revoked`, `inv_accepted`. Reset links: `reset_valid`, `reset_expired`.

## Added 2026-10-17 (Flow 4 School setup)
| Use | Name / value |
|---|---|
| Schools of Demo Education Trust | Demo School Bopal (BOP, CBSE English Nursery to 12, UDISE 24010100101, 538 students), Demo School Satellite (SAT, GSEB Gujarati 1 to 10, Government aided, UDISE 24010100999, 312 students, 14 open dues: cannot be archived), Demo School Thaltej (DST, CBSE English Nursery to 8 + GSEB Gujarati 1 to 8, no UDISE and no Principal: the school to take Live), Demo Pre-school Thaltej (DPT, the example for the New school wizard, short code free) |
| Plan limits (demo) | None. Each school has its own plan; see "Billing demo data" below |
| Principals | Kiran Desai (Bopal, since 1 Apr 2024), Pallavi Dave (Satellite, SAT-0001, 98250 30007); past Principal Bharat Solanki (Bopal, 10 Jun 2019 to 31 Mar 2024) |
| Leaders of Bopal | Sunita Mehta (Vice Principal, whole school), Sunil Trivedi (BOP-0018, 98250 30005, Section Head, Primary), Anjali Mehta (BOP-0021, 98250 30006, Coordinator, Middle and Secondary) |
| Staff candidates for Principal | Rekha Joshi (BOP-0012, 98250 30003), Mitesh Pandya (BOP-0015, 98250 30004); Hetal Trivedi (SAT-0007) as a Coordinator example |
| Demo UDISE codes | 24010100101, 24010100999 (anything else with 11 digits works, for example 24010100777) |

## Added 2026-10-17 (Flow 2 Organization onboarding)
| Use | Name / value |
|---|---|
| Organization whose trial ended unpaid (blocked view) | Example Group of Schools, Surat (school Example Public School, code EPS), PAN AABTE4321L |
| Owner of that organization | Jaydeep Bhatt, 98250 80004 |
| Principal of that organization (sees "Ask the owner to pay") | Kavita Rao, 98250 80005 |
| Saved sign-up drafts (Resume screen) | 98250 90001 (Example Learning Trust, step 3), 98250 90002 (draft older than 1 year) |
| PANs | Demo Education Trust ABCTE1234F (a new Trust with this PAN gets no free trial), Sample Vidya Society AAACS5678K |
| Free numbers to try "Start your Trust" | any valid number not listed above, for example 98765 00011 |

## Rules for use
- A name above is used only for the job in its row.
- Applicants, enquiry children and other non-cast people are invented per flow and must not repeat a cast name.
- Avatar initials always come from the name, never typed.
- Add new names here before using them in seed data or screens.

## Added 2026-10-17 (Flow 5 Departments and staff)
| Use | Name / value |
|---|---|
| Staff of Demo School Bopal | 64 records (`BOP-0001` to `BOP-0064`, never reused): the cast above plus generated colleagues. Generated names are built from the first-name pools (30 female, 30 male) and 30 surnames in `src/mock/staffSeed.ts`, and never repeat a cast name. Satellite, Thaltej and the other schools get fewer records the same way. |
| Shared contact number | Mahesh Parmar (BOP-0048, Security Guard) has no phone of his own; the school's gate number 98261 00099 is stored as a shared number and he has no login |
| On notice | BOP-0033 (a generated colleague), last working day 10 days from today; becomes Left the morning after |
| Left | BOP-0063 (PRT Teacher, left 3 days ago, "Moved to another city": can be reinstated for 4 more days) and BOP-0064 (Office Clerk, left 40 days ago, "Resigned": must be added again) |
| Invite not accepted | Karan Trivedi (BOP-0005, Receptionist, on probation) and up to 3 generated colleagues |
| HR Executive of Bopal | A generated colleague (mobile 98261 00058); receives correction requests |
| Departments | The 14 standard departments for every school (Hostel off for a day school) plus the Trust department "Trust Office" (all schools); a custom department used in tests: Sports |
| Names used in examples | Asha Rawal (new teacher, `asha@demo-school.example`, 98260 11111 in the import template), Bela Shah, Ramila Rana (second person on a shared number), Group Audit (a Trust department example). Rows of the import sample use generated names. |

## Added 2026-10-17 (Flow 3 Owner first run)
| Use | Name / value |
|---|---|
| Governance roles of Demo Education Trust | Harish Patel Chairman (Owner), Priya Nair Managing Trustee (Full access), Anil Kumar Treasurer (Approver), Meena Shah Trustee (View only, Demo School Bopal only), Kiran Desai Secretary (Full access) |
| Invite waiting (7 days) | Vandana Joshi, Trustee, View only, Demo School Satellite only, 98250 20005 (link `inv_trust_valid`) |
| Invite expired | Rajesh Amin, MD / Director, Approver, 98250 20006 (link `inv_trust_expired`) |
| Free number to try "Invite member" | any valid number not listed, for example 98765 00020 (name Dilip Raval) |
| Registration data of the demo Trust | Public Charitable Trust, registration E/4521/Ahmedabad, GSTIN 24ABCTE1234F1Z5, 850 students, one plan per school (see "Billing demo data") |
| Documents of the demo Trust | 5 of 8 required uploaded: verified (organization PAN, signatory PAN, trust deed), in review (address proof, authorisation), needs a new file (registration certificate: "The page with the registration number is cut off."), missing (beneficial owner declaration, trustee list); 12A/80G/10AC uploaded |

## Billing demo data (added 2026-10-17)
| Use | Name / value |
|---|---|
| Plans | Up to 500 students, Rs 25,000; Up to 1,000 students, Rs 45,000 (2,000 message credits included); Enterprise, priced by quote. GST 18% extra. Free trial 14 days. |
| Add-ons | Message credits, Live bus tracking (per bus per month), White-label parent app (Trust scope), Data migration and training |
| Coupons | WELCOME10 (10% off a first payment), SAVE2000 (Rs 2,000 off, renewals allowed), EXTRA60 (60 free days), MESSAGES50 (add-on discount), EARLYBIRD (expired, shows the expired message) |
| Demo Education Trust, per school | Bopal: 1,000 plan, Active, 6 buses; Satellite: 500 plan, Renew soon; Thaltej: paid 8 days ago, waiting to go Live; Pre-school Thaltej: free for the New school wizard (700 students picks the 1,000 plan) |
| Example group of schools | Free trial used; its school ended unpaid (blocked): Jaydeep Bhatt (Owner, 98250 80004) and Kavita Rao (Principal, 98250 80005) see "Payment is needed" |
| Invoices | Numbered `CMP/<financial year>/<4 digits>`; credit notes `CN/<financial year>/<4 digits>` |
