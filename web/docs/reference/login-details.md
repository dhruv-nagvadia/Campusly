# Login details (demo accounts, one file to check any time)

All accounts are **fake demo data** from the simulated backend (`src/mock/seed.ts`). Nothing here is a real person or a real password. People and roles are described in [demo-cast.md](demo-cast.md); this file is only "how do I sign in as X".

## How to sign in
1. Open the app (`npm run dev`, or the preview pane; port 5173) and go to `/sign-in`.
2. **Mobile accounts:** press **View demo accounts** under the sign-in form (mock mode only; people grouped by role with search, tap one to fill the number) or type the 10-digit mobile, then press Send OTP. There is no real SMS. The code arrives as a **demo SMS notification** at the top right of the screen (`src/dev/DemoSms.tsx`); press **Fill code** and it signs in. The same code is also in:
   - the **Dev panel**, which is hidden so demos look clean: press **Alt+Shift+D** to show or hide the wrench at the bottom left (remembered per browser), then "Latest sign-in codes". The database in localStorage is packed, so it cannot be read by eye: use the banner or the Dev panel.
3. **Email accounts** (only the five marked "email" below): use the email and the password `Demo@12345`.
4. **Platform admin console** (Nikhil): after the code, the authenticator step asks for a 6-digit app code. The Dev panel shows the current code. Secret `JBSWY3DPEHPK3PXP`; backup codes `4821-9037`, `1175-6642`, `8803-2519`, `3394-7706`, `6657-1182`.
5. To sign out for a clean test: use the account menu, or remove `campusly.state.v1` from localStorage.
6. After a seed change (`DB_VERSION` bump, now 30) clear localStorage or restart the dev server, otherwise the browser keeps the old demo data and everyone is signed out.

## Demo phone apps
- **Campusly Family** (parents and students): open `/app/family`, sign in as Nirav Sharma (9825070001) and pick the Parent profile.
- **Campusly Staff** (every school role): open `/app/staff`, sign in as Isha Menon (teacher), Kiran Desai (Principal), Hiral Modi (cashier) or Suresh Rana (driver).
- On a laptop the app shows inside a phone frame; on a phone it fills the screen. **Back to the web app** (or More > Open the web version) returns to the normal layout.

## Trust and school accounts (use these most)
| Who | Mobile | Role / workspace | Good for testing |
|---|---|---|---|
| Harish Patel | 9825020001 | Trustee, **Owner** (Demo Education Trust) | everything at Trust level, approving corrections, billing |
| Priya Nair | 9825020002 | Trustee, Full access | edit setup, cannot do Owner-only actions |
| Anil Kumar | 9825020003 | Trustee, Approver | approvals only |
| Meena Shah | 9825020004 | Trustee, **View only** (Bopal only) | read-only banners, disabled buttons with reasons |
| Kiran Desai | 9825030001 (also email `kiran.desai@demo-school.example`) | **Principal**, Demo School Bopal; also Trustee Full access | the main school workspace; "Choose a workspace" screen |
| Sunita Mehta | 9825030002 | Vice Principal, Bopal | view-only leader |
| Sunil Trivedi | 9825030005 | Section Head, Primary (Bopal) | leader limited to a class scope |
| Anjali Mehta | 9825030006 | Coordinator, Middle and Secondary (Bopal) | place and balance divisions in scope |
| Rohan Patel | 9825040001 (also email `rohan.patel@demo-school.example`) | **Administrative Officer**, Bopal | student records, import, corrections (maker) |
| Neha Shah | 9825040002 | Admission Counsellor | office staff view |
| Karan Trivedi | 9825040003 | Receptionist (invite not accepted yet) | invite flow |
| Rakesh Shah | 9825040004 | Accountant | maker of fee structures, concessions, opening dues; Fees tab of a student; Home tiles |
| Hiral Modi | 9825040005 | Cashier | collects fees at the counter (Collection, Collect fees, Receipts, Cheques read, Day close, Defaulters, reminders and demand notices); cannot refund, raise charges or change cheques |
| Isha Menon | 9825050001 | Teacher, class teacher of Class 11-A, Bopal | My class, My profile, Attendance (marks 11-A, asks a correction on a locked day, one correction of hers waits for the Principal) |
| Meera Joshi | 9825060001 | Librarian | department staff (heads the Library department, so Services shows Library membership) |
| Suresh Rana | 9825060002 | Driver | driver menu |
| Nirav Sharma | 9825070001 | Parent (and a student login on the same number) | "Who is using the app?"; Parent workspace: Fees, Pay (test gateway), Receipts of the two Sharma children (Flow 12c) |
| Ritu Bhansali | 9825070099 | Parent (and a student login on the same number) of the Class 9-A student at roll 12 | Results (Flow 15c-1): a published Periodic Test 1 result with the "New" tag, Acknowledge, Ask for a re-check, the subject remarks; the Student login sees it read only. Accept the privacy notice on first sign-in |
| Pallavi Dave | 9825030007 | Principal, Demo School Satellite | second school |

## Student attendance demo (Flow 13b)
Demo School Bopal has 30 school days of registers for every division. Today three divisions (1-A, 4-A, 7-A) are not marked. Aarav Sharma (Class 2-A) has absent, late and half days; one Class 10 child is Below and one Class 9 child is on Watch; Class 12 is frozen up to 9 Sep 2026. Sign in as Isha Menon to mark 11-A, as the Principal (Kiran Desai) for Daily attendance, Attendance rules (with Freeze), Monthly register, the student Attendance tab and the correction in Approvals.

## Student leave demo (Flow 13c, DB version 23)
Clear the browser storage once after pulling (`campusly.mockdb.v2`) so version 23 is seeded. Sign in as Nirav Sharma (9825070001), Parent profile and workspace: Attendance shows Aarav Sharma (95.6%); Leave shows three leaves of his (one Approved, one Rejected with the teacher's note, one Pending). Isha Menon (9825050001) sees Leave requests with a count, a leave waiting for her in the register of 11-A, an explained absence, and a long leave. Kiran Desai (Principal, 9825030001) has a long leave at step 2 and Absent alerts for the last two school days and today (Send now releases the queued ones; a number ending in 0 goes by SMS, others by WhatsApp). Rohan (Administrative Officer, 9825040001) sees two follow-ups (level 1 to call, level 2 contacted) and the Home card "Follow-ups to call". Low attendance lists the Class 10 child (Below) and the Class 9 child (Watch) with the messages already sent.

## Parent pages in the Parent workspace (Flow 12c)
Sign in as Nirav Sharma (9825070001), choose the Parent profile and workspace. Fees (`/parent/fees`) shows the two Sharma children of Demo School Bopal; Pay opens the order page and then the **test gateway** (`/gateway/<token>`, no sign-in, nothing is charged). The gateway page has Pay successfully, Decline, Close without paying and a Test options section (delayed confirmation, confirmation twice, a different amount, a wrong signature). The Accountant (Rakesh Shah) sees the result under Fees > Online payments.

## Parent pages (Flow 10, no sign-in)
Parents never sign in: they use links. School code of Demo School Bopal is `BOP`: enquiry form `/admission/BOP`. Registration, documents and offer links carry a token and are shown on the application detail (Copy link) and in the Dev panel messages. The registration link of an enquiry is `/admission/register/<enquiry id>` (also sent by "Send registration link" on the enquiry).

## Sign-in edge cases
| Who | Mobile | What happens |
|---|---|---|
| Vandana Joshi | 9825020005 | Trust invite waiting (View only, Satellite) |
| Rajesh Amin | 9825020006 | Trust invite expired |
| Bhavesh Pandya | 9825080001 | Only workspace is suspended: "Access is paused" |
| Hetal Trivedi | 9825080002 | One active, one suspended workspace |
| Dev Parekh | 9825080003 | Status Left: cannot sign in |
| Jaydeep Bhatt | 9825080004 | Owner of Example Group (trial ended unpaid): "Payment is needed" |
| Kavita Rao | 9825080005 | Principal of that group: "Ask the owner to pay" |
| 9825090001 | – | Saved sign-up draft (Example Learning Trust, step 3) |
| 9825090002 | – | Saved sign-up draft older than a year |
| any other valid number, e.g. 9876500011 | – | Starts "Start your Trust" (new organization) |

## Platform console
| Who | Mobile | Email | Notes |
|---|---|---|---|
| Nikhil Verma | 9825010001 | `nikhil.verma@campusly.example` | Platform admin with authenticator (see step 4) |
| Sana Qureshi | 9825010002 | `sana.qureshi@campusly.example` | Support, no authenticator yet (setup screen) |

## Email accounts (password `Demo@12345` for all)
`nikhil.verma@campusly.example`, `sana.qureshi@campusly.example`, `kiran.desai@demo-school.example`, `rohan.patel@demo-school.example`. Reset links: `reset_valid`, `reset_expired`. Invites: `inv_valid`, `inv_expired`, `inv_revoked`, `inv_accepted`, `inv_trust_valid`, `inv_trust_expired`.

## Keep this file true
When a seed person, mobile, role or password changes, change it here in the same session (and in [demo-cast.md](demo-cast.md)). The Dev panel "Demo accounts" list is generated from the live database and always shows the current set.

## Staff attendance demo (Flow 13d, DB version 25)
Clear the browser storage once after pulling (`campusly.mockdb.v2`) so version 25 is seeded. Demo School Bopal keeps staff attendance from its 10th working day back (or the last 3 working days of the previous month). The demo keeps going by itself: a new day or later time of day adds the punches the devices would have sent (not for Isha today). The previous month stays open so you can try Close month and Reopen as the HR Executive. Open the Dev panel (wrench, bottom left): **My phone** sets the location (inside, outside, off, fake), the network (online, offline) and the clock of the phone that presses Punch in.
- **Isha Menon** (9825050001, Teacher): My attendance in the menu. She has no punch today, so Punch in works when the phone is inside the campus (outside, off and fake are refused with a message; a clock 10 minutes off sends the punch to HR; offline keeps the press on the phone until the network is back). One earlier day is Not punched: open it and send a Missed punch.
- **Vaishali Kothari** (HR Executive, 9826100058): Staff attendance under People: Today (tiles, filters, Add punch, Mark absent, Punches for review, Waive late marks), Shifts and settings, Devices and import (device "Main gate", two unmapped punches of device user 999, CSV import with a dry run), Months (the previous month can be closed, then reopened with a request to the Principal; the running month cannot be closed until it ends; Keep open; exports). The missed-punch request of one staff member waits in Approvals.
- **Kiran Desai** (Principal, 9825030001): Staff attendance under Daily (read only), Home "Staff today", approves a Late waiver or a Reopen request in Approvals.
- **Rohan** (Administrative Officer, 9825040001): can change Shifts and settings fields marked for him and the devices, but not add punches.

## Proxy and substitution demo (Flow 13e, DB version 26)
Clear the browser storage once (`campusly.mockdb.v2`) so version 26 is seeded. Sign in as Kiran Desai (Principal, 9825030001): Substitutions (Daily menu) opens the board of today. On a school day Demo School Bopal already has teachers away (approved leave, Exam duty, marked absent) and five proxies given; on a holiday or Sunday the board says there is nothing to cover, so open tomorrow with the date field and use **On duty** to send a teacher away (a teacher with a timetable on that day, for example Nidhi Jani BOP-0041 on a Wednesday), then **Assign** or **Auto-assign**. Proxy rules (Principal edits), Printed sheet and Log and allowance are in the tab row. The HR Executive has Proxy log in the People menu; a teacher who was given a proxy has My proxies (sign in with their own mobile; a new account sees the privacy notice first). Sunil Trivedi (Section Head, 9825030005) and Anjali Mehta (Coordinator, 9825030006) see only their own scope on the board.

## Period-wise attendance demo (Flow 13f, DB version 27)
Clear the browser storage once (`campusly.mockdb.v2`) so version 27 is seeded. At Demo School Bopal **Primary (Classes 1 to 5) takes attendance period by period**; 1-A, 1-B and 2-A have a published timetable, so they have period registers for the last 30 school days. Sign in as Kiran Desai (Principal, 9825030001): Attendance rules shows the Attendance mode switches; Period attendance (Daily menu) lists the periods of a day (on a holiday open a past school day with the date field); Subject-wise attendance shows 1-A by subject; Opening attendance is the import. A teacher of those classes (for example Kunal Bhatt, Physical Education) sees My periods; on a school day today's periods that are over are marked and about one in seven is left open to mark. The daily Mark screen of a Primary class says it is filled from the first period.

## Circulars and staff notices demo (Flow 14a-1, DB version 28)
Clear the browser storage once (`campusly.mockdb.v2`) so version 28 is seeded. Demo School Bopal has eleven circulars made by the real service (numbers `CIR/26/0001` to `0011`): an all-parents circular by email and the app, an **Emergency** to Classes 1 to 5, a Class 4 circular that was **Withdrawn** with its correction (`0003` and `0004`), a Class 7 circular by Anjali Mehta, a Classes 6 to 8 circular by the Administrative Officer with one reminder already sent, a **staff notice**, three circulars by Isha Menon (one approved and sent, one **Waiting for approval**, one **Returned**), and `0011` "Parent meeting this Saturday" to Class 10, sent minutes ago, whose WhatsApp step is still waiting. Nirav Sharma's family has **two unread** circulars (`0001` and `0002`) after a fresh seed (and, from 14a-2, one unread consent form). The message credits balance is 1,164 of 2,000. Read figures come from a repeatable hash, so they are the same on every seed. There is no clock: due steps are released when a circular screen is read and by **Run due steps now**.
- **Kiran Desai** (Principal, 9825030001): Circulars and notices (list, tiles, detail with delivery steps and the families list, New circular to anyone, Withdraw, Remind, download unread with full mobile numbers), the approval of Isha's waiting circular in Approvals (type Circulars; the Return reason takes 5 to 300 characters), Communication rules (only the Principal can save), message credits, Could not deliver, Run due steps now, Home cards.
- **Rohan Patel** (Administrative Officer, 9825040001): sends to all parents, to staff and to any class; Remind; full mobile numbers; Run due steps now; credits and Could not deliver; cannot save the rules.
- **Sunita Mehta** (Vice Principal, 9825030002): sends like the office but sees masked mobile numbers and cannot run due steps.
- **Anjali Mehta** (Coordinator, scope Classes 6 to 10, 9825030006): composer offers classes and divisions inside the scope only (Class 11 is refused), no "all parents", no staff notice, no Emergency; sees her own and in-scope circulars; masked mobile numbers.
- **Sunil Trivedi** (Section Head, Primary 1 to 5, 9825030005): same, inside Primary.
- **Isha Menon** (Teacher, class teacher of 11-A, 9825050001): writes only to own divisions, the button says "Send for approval" and the approver is the Principal (nobody in Classes 6 to 10 scope covers Class 11); sees only her own circulars; Edit and send again on the Returned one; Draw back on the waiting one; Staff notices in the menu (the demo staff notice is in her list); no mobile numbers anywhere.
- **Harish Patel** and **Meena Shah** (Trustees): read the list, detail, families (masked mobiles), rules and credits; no New circular (the screens say why).
- **Neha Shah** (Counsellor, 9825040002) and the other office roles: no circular menu (the API answers NOT_ALLOWED).
- **Nirav Sharma** (9825070001), Parent workspace: Messages lists the circulars for the Sharma children (a whole-school circular, Class circulars); opening one marks the family read; a withdrawn one stays with a tag. In his **Student** profile (Aarav Sharma, linked to his real student record) the notices page is offered from Class 6 (change it in the rules); opening a notice is not a read.
- **Public link:** `/public/circulars/<token>` needs no sign-in; a token is `tokenOf(circularId, guardianId)` from `src/mock/communicationDelivery.ts` (24 hex characters), and the links in the outbox sample messages are `campusly.example/c/<token>`. Opening one records a Read with the channel of that link.

## Polls and consent forms demo (Flow 14a-2, DB version 31)
Clear the browser storage once (`campusly.mockdb.v2`) so the new version is seeded. Demo School Bopal gains four forms made by the real service: `CIR/26/0012` **PTM slot preference** (open poll for Classes 2 and 3, about two thirds of the families answered, closes in 7 days), `0013` **Summer camp interest** (closed poll for Class 2), `0014` **Annual Day participation** (open consent form for Class 2, 40 children: a mix of consent and no consent, one answer changed, one **paper slip recorded by the office**, closes in 7 days) and `0015` **Museum visit for Class 3-A** (closed consent form, three groups, one late paper slip). Answers come from a repeatable hash, so they are the same on every seed. A form closes at 23:59:59 of its closing date; there is no clock, so the first screen read after that closes it (as in 14a-1). The office can record a paper slip until 7 days after closing.
- **Nirav Sharma** (9825070001), Parent workspace: Messages now lists five circulars. `0014` Annual Day participation is **waiting** for him: two items, Aarav and Om Sharma (Class 2-A), each answered on its own; answering one makes the row "partly answered", both make it "answered". `0012` PTM slot preference is **answered** (Jyoti Rathod answered first, he changed it: two history rows, "byMe" is true). `0013` Summer camp interest is **closed** and unanswered ("This poll is closed."). The list carries `answerState` and `closesOn` per form and `awaitingAnswer` (1) for the Home card.
- **Kiran Desai** (Principal, 9825030001): results of every form (counts, bars, the "x of y families responded" line, consent groups with "no answer" apart), the answer list with filters and the history of one row, **Close form** now (never reopened), CSV download (answers, no answer, both), the **printable consent list** in three groups, Record paper consent (drawer data from `paper-options`); withdrawing a form keeps its answers. She can send a poll and a consent form.
- **Rohan Patel** (Administrative Officer, 9825040001): sends polls and consent forms, records paper consents (`ANSWER_EXISTS` first, then again with `replaceExisting`; `PAPER_WINDOW_OVER` 8 days after closing), closes forms.
- **Anjali Mehta** (Coordinator, scope Classes 6 to 10): can send a consent form to classes inside her scope, not a poll (`KIND_NOT_ALLOWED`); sees and closes her own forms; cannot record a paper slip on a form somebody else sent.
- **Isha Menon** (Teacher): `KIND_NOT_ALLOWED` for a poll or consent form and she cannot see any form. **Harish Patel** (Trustee): reads results and downloads, cannot close or record (`READ_ONLY`). **Nirav Sharma's Student login:** answering is refused (`NOT_ALLOWED`); the notice says "Your parent answers this in the parent app."
- No mobile number leaves the forms: the stored answer keeps the guardian's number for the school; no result, list, history, download or print has one (a test walks them).

## Homework and the parent Diary demo (Flow 14b-I, DB version 29, now 30)
Clear the browser storage once (`campusly.mockdb.v2`) so the new version is seeded. Demo School Bopal has 30 homework and classwork items of the last 5 school days (made by the real service, so the figures follow the rules). Seen marks come from a repeatable hash. Online submission is on from Class 6.

| Page | Sign in as | Mobile | What to see |
|---|---|---|---|
| b1 Homework list, b2 Post, b3 Detail, b4 Review, Home card "Homework to review" | **Isha Menon**, Teacher | 9825050001 | Mine tab (English of 8-A, 8-B, 9-B, 11-A, 11-B): "Letter to the editor" (8-A, online: reviewed, redo asked, waiting, one Late), "Unit 4 comprehension" (8-A, online, 6 to review), "Poem summary" (9-B, online), a classwork and a notebook homework of 11-A and 11-B; My class tab (class teacher of 11-A); post to 8-A and 8-B in one step, a due date on a Sunday (notice), an online tick, edit, withdraw |
| b5 Homework overview, download register, Diary rules | **Kiran Desai**, Principal | 9825030001 | All five days, tiles (Seen by parents, No homework in 3 days names such as 5-B and 8-B, Online submissions), by division table, latest table, **Download homework register**; withdraw another teacher's homework with a reason; edit the Diary rules |
| b5 in scope, Home card "Divisions with no homework" | **Anjali Mehta**, Coordinator (Classes 6 to 10) / **Sunil Trivedi**, Section Head (Classes 1 to 5) | 9825030006 / 9825030005 | Only the divisions in scope; the Home card with the count |
| b5 read only, Diary rules read | **Rohan Patel**, Administrative Officer / **Meena Shah**, Trustee (View only) | 9825040001 / 9825020004 | Rohan: overview and rules (can edit rules), no download; Meena: overview read only with the reason, no homework list (403), no download |
| b6 Parent Diary, b7 Submit work | **Nirav Sharma**, Parent | 9825070001 | Aarav Sharma (2-A, period-wise, notebook homework only): homework due, a classwork with **Missed in class** (a period he was absent), newest items not seen yet (opening the page marks them seen), the second child of the family |
| b6 and b7 with online work | **Sejal Parmar**, Parent (new, 2nd demo parent) | 9825070002 | A child of 8-A: "Algebra exercise 4.2" and "Unit 4 comprehension" to submit, "Letter to the editor" with **Redo asked** and the teacher's remark (send again), the newest items not seen; submit up to 5 photos or 1 PDF, then sign in as Isha Menon (or the Maths teacher) to review |

Teachers other than Isha Menon have no login in the demo (their allocations still hold): to try the second teacher of a pair, the class teacher's read only view or a covering teacher, give the staff member a Teacher workspace in Staff or use the tests. All 14b-I data is fake demo data.


## Syllabus, planned dates, locks and requests demo (Flow 14c-1, DB version 30)
Clear the browser storage once (`campusly.mockdb.v2`) so the new version is seeded. Demo School Bopal (made by the real services, so the figures follow the rules): **Class 7 Mathematics** and **Class 6 Mathematics** are Published from the board starter lists; **Class 9 Science** is a Draft from a starter list; **Class 8 Mathematics** is a Draft made by hand with one chapter that has no periods (the Publish checklist has something to show). Planned dates were spread evenly from today to the planned finish date for 7-A, 7-B and 6-A (6-B has no plan yet). Term 1 of Class 7 Mathematics is **locked** by the Coordinator and the 7-A teacher has one request waiting (`PCR/26/0001`). All other class subjects have no syllabus ("Not started"). The syllabus settings are not saved (the page says "Using standard settings").

| Page | Sign in as | Mobile | What to see |
|---|---|---|---|
| c1 Planner, c2 Syllabus editor, c3 Start (by hand, copy, board template), c4 Import, c5 Copy / template, c6 Planned dates, c13 Settings | **Kiran Desai**, Principal | 9825030001 | Planner: tiles (2 Published, 2 Draft, the rest Not started), the date-change request waiting (1). Open Class 7 Mathematics (Published, v1, change log, "Edit published syllabus" with a reason of 10 to 200 characters). Open Class 8 Mathematics (Draft): Publish is refused with "1 chapter has no planned periods". Delete the Class 9 Science Draft and start it again from the board template. Start Class 8 Science by Import (use the template file), by Copy (Class 7 Mathematics) or by hand. 7-A plan: Spread evenly (preview, then Save), move a date onto a Sunday to see the warning with its confirm, "Not for this division" with a reason, lock or unlock a term, approve or reject the request (approve changes the dates at once). Settings: the only role that can save |
| c1 and c6 inside the scope | **Anjali Mehta**, Coordinator (Classes 6 to 10) | 9825030006 | Planner with "Your scope: ..."; Class 11 shows "This class is outside your section." and cannot be started. She locked Term 1 of Class 7 Mathematics and can decide the waiting request; Lock / Unlock on the 7-A plan |
| c1 outside the scope | **Sunil Trivedi**, Section Head (Classes 1 to 5) | 9825030005 | Every class is readable, nothing can be started, changed, locked or decided ("This class is outside your section."); no requests listed |
| c1 and c13 read only | **Meena Shah**, Trustee (View only) / **Harish Patel**, Owner | 9825020004 / 9825020001 | Planner, syllabus, plan, requests and settings read only with "Trustees can read the syllabus but not change it." |
| c13 read | **Vice Principal** | 9825030002 | Settings shown with "Only the Principal changes these settings."; builds, locks and decides like the Principal |
| c6 teacher side, My plans | **Dipti Thakkar**, Teacher (7-A and 6-A Mathematics) | 9826100017 | My plans (from `GET /syllabus/my-plans`): 7-A Mathematics, locked, one open request; open the plan: the open Term 2 chapters can be changed, a locked chapter shows "Send a request", Spread evenly is off for her (a lock covers a chapter), her waiting request can be withdrawn. 6-A Mathematics is not locked: Spread evenly works |
| c6 teacher side | **Dhaval Barot**, Teacher (7-B and 6-B Mathematics) | 9826100019 | 7-B plan with Term 1 locked; **6-B has no plan**: use Spread evenly (preview, Save) |
| no access | **Rohan Patel**, Administrative Officer | 9825040001 | Planner, syllabus and settings answer `NOT_ALLOWED` ("Your role cannot open the syllabus planner.") |

Teachers see a syllabus only when it is Published. To see "Draft" syllabi as a teacher, sign in as the Principal. The clock is real, so the spread starts today; if today is after the planned finish date (last working day of February) the seed leaves the plans empty. All 14c-1 data is fake demo data.


## Progress, alerts and reports demo (Flow 14c-2, DB version 32)
Clear the browser storage once (`campusly.mockdb.v2`) so the new version is seeded. The 14c-1 syllabi are dated from the day they were made, so they can never be behind. The demo therefore adds two small Published syllabi for **Class 4** (Mathematics, 10 chapters; English, 8 chapters; two topics each), spread evenly from the start of the year, and ticks them (the structure and dates come from the real services, the ticks are seeded records). The figures are worked out from today, so they follow the real clock:
- **4-A Mathematics** (Sunil Trivedi): behind by 4 chapters. The check of the previous teaching day already alerted the teacher (`teacher_lag`) and the Principal (`principal_lag`, level 4) and sent Sunil a `daily_summary`.
- **4-A English** (Ishita Goswami, class teacher of 4-A): on track; one chapter was ticked by mistake three days ago and undone two days ago with a reason (in the activity list, not in the figures).
- **4-B English** (Gaurav Iyer, class teacher of 4-B): one chapter ahead.
- **4-B Mathematics**: no teacher allotted, so it is in the "No teacher allotted" list only.
- 7-A, 7-B and 6-A Mathematics (14c-1) have no ticks and are "On track"; 6-B Mathematics has no dates ("No plan").

The daily check runs by itself: the first read of Progress, Alerts, Check or Home after 16:00 (IST) on a teaching day releases it, or the Principal presses "Run the check now" (`POST /syllabus/check/run`). To see new alerts, undo ticks as the office until a division is 2 or more chapters behind, then run the check.

| Page | Sign in as | Mobile | What to see |
|---|---|---|---|
| c7 My syllabus (teacher) | **Ishita Goswami**, Teacher (class teacher of 4-A, English 4-A) | 9826100029 | Card for 4-A English (on track, the chapter being taught with its topics, tick a topic or Done). Second tab "My class": every subject of 4-A, read only ("Only the teacher of 4-A Mathematics ticks progress.") except her own. Tick a chapter dated up to 7 days back; a tick sent twice with the same request id is saved once |
| c7 teacher, ahead | **Gaurav Iyer**, Teacher (class teacher of 4-B, English 4-B) | 9826100026 | 4-B English "Ahead"; his My class tab shows 4-B Mathematics with "No teacher allotted." |
| c7 and c9 for a leader who teaches | **Sunil Trivedi**, Section Head (Classes 1 to 5), also teaches 4-A Mathematics | 9825030005 | His one workspace is the Section Head one: My syllabus shows 4-A Mathematics (behind by 4), he ticks and also corrects as the office. Undo a tick made on an earlier day: a reason of 10 to 200 characters is required and he (as Section Head) is told. Progress board: only Class 4 rows, 4-B Mathematics in the no-teacher list; Alerts: his three messages |
| c8 Progress board, c9 detail, c10 Report, Alerts, Check | **Kiran Desai**, Principal | 9825030001 | Board: tiles, class chips ("Class 4: 1 behind"), rows sorted by lag, filters, "as of" date, last check. Detail 4-A Mathematics: chapters with planned dates, who ticked, the office correction (add or undo, always with a reason), change log. Report: rows, totals per class and for the school, CSV export, print. Alerts list (3 rows) and the check page with "Run the check now". Spread evenly on 4-A Mathematics leaves the done chapters out |
| c8 inside a scope | **Anjali Mehta**, Coordinator (Classes 6 to 10) | 9825030006 | Board and report show Classes 6 and 7 only ("Your scope: ..."), no alerts of Class 4; she cannot correct a Class 4 tick ("This class is outside your section.") and cannot run the check ("Only the Principal or the Vice Principal runs the check."). She also teaches (My syllabus has her own cards) |
| c8 and the check, Vice Principal | **Sunita Mehta**, Vice Principal | 9825030002 | Whole school like the Principal; may run the check and correct a tick |
| c8, c10 and c15 read only | **Harish Patel**, Owner / **Meena Shah**, Trustee (View only) | 9825020001 / 9825020004 | Board, report, alerts and check read only ("Trustees can read the syllabus but not change it."), CSV export allowed. Trust overview (`/trust/syllabus`): one card for Demo School Bopal (covered, planned, behind, plans missing, no teacher); a school with no Published syllabus is not listed |
| c15 Home cards | any of the above | | Teachers: "Syllabus now" (one line per own division-subject with status); leaders: covered and behind figures of their scope; the Principal also sees how many class-subjects have no Published syllabus |
| no access | **Rohan Patel**, Administrative Officer | 9825040001 | Board, report, alerts, check and My syllabus answer `NOT_ALLOWED` |

Isha Menon (9825050001, teacher) has no Class 4 allotment: opening 4-A Mathematics gives "This is not one of your divisions and subjects." Teachers other than the ones above have no login unless given a Teacher workspace in Staff. All 14c-2 data is fake demo data.


## Notes to parents demo (Flow 14b-II, DB version 33)
Clear the browser storage once (`campusly.mockdb.v2`) so the new version is seeded. Demo School Bopal has 16 templates and 35 notes made by the real services (29 sent, 4 waiting for a check, 1 returned, 1 withdrawn); all fake demo data. The text of a note never goes to WhatsApp or SMS.

| Page | Sign in as | Mobile | What to see |
|---|---|---|---|
| b8 My notes, b9 Write, b10 Note, b11 Notes for my class, b12 Informed by phone | **Isha Menon**, Teacher (class teacher of 11-A) | 9825050001 | Her own notes and a group note to three students of 11-A; as class teacher, Not seen, Needs reply, Informed by phone. Her Behaviour notes go to the Vice Principal for a check. |
| b14 Check before sending, b13 Notes overview | **Sunil Trivedi**, Section Head (1 to 5) / **Anjali Mehta**, Coordinator (6 to 10) / **Sunita Mehta**, Vice Principal | 9825030005 / 9825030006 / 9825030002 | Waiting Behaviour notes in their own scope with the full text; approve, return with a reason, or approve several. Overview and CSV (no note text) for their scope. |
| b13 overview, b15 templates, Do not send notes | **Kiran Desai**, Principal | 9825030001 | All notes, the other waiting notes with "Waiting for ...", templates (edit), the Family tab flag. |
| Do not send notes, read only | **Rohan Patel**, Administrative Officer | 9825040001 | Sets and clears the flag (8-A has two blocked guardians); reads the overview, no download. |
| b16 Parent notes, b17 One note | **Nirav Sharma**, Parent | 9825070001 | Aarav and Om (2-A): a seen Appreciation, an unseen Academic note (chip on the Diary) and a Health thread with the parent's reply last. Acknowledge, reply (20 a day). |
| b16 Parent notes | **Sejal Parmar**, Parent (8-A) | 9825070002 | One seen and one new note. |
| Trustee | **Meena Shah**, Trustee | 9825020004 | Every notes call answers "not allowed": trustees do not read notes. |

Other teachers have no login in the demo (their allocations still hold); use the tests or give the staff member a Teacher workspace in Staff.
