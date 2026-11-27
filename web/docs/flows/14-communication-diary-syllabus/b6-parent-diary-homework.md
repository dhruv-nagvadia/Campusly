# B6. Parent: Diary, Homework

Flow folder: `14-communication-diary-syllabus` | Brief: `0-requirements-14b-diary.md` (sections 1, 4 HW2, HW11, HW12, HW14, HW17, 11 screens b6 and b21, 18) | Part: **14b-I Homework and the parent Diary** | Surface: responsive web, phone first.

Role: **Parent** (the Parent workspace; guardian found by mobile number). Route: `/parent/diary` (`?studentId=` picks the child). Menu: Parent **Diary**. API: `getParentDiary` (`ParentDiaryDto`), `getParentHomework` (`ParentHomeworkListDto`), `markHomeworkSeen`. The submit drawer is screen b7.

## Purpose
Show a parent what their child has to do and what was taught, one child at a time, and tell the school (without any extra step) that the family has seen it. Where the school asks for online work, let the parent send a photo from here.

## Entry and exit
- Comes from: the menu item **Diary**, the Home card **Homework due** (opens the page with that child chosen).
- Goes to: b7 (drawer, **Submit photo**, **Upload again**). The tab **Notes** is built in part 14b-II and is drawn disabled until then.

## Fields and content
- Title **Diary**, subtitle "Homework and classwork from the school."
- **Strip of tabs**: **Homework** (current) and **Notes**. Notes is drawn disabled and a line under the strip says why ("Notes: Comes in a later part.").
- **Child chips** (a tab strip, only when the family has 2 or more children): the child's name, the count of homework due after it when above 0. The login's own child is first. The chosen child is also written to the address (`?studentId=`). Under the chips (or alone with one child) a line names the child: "Aarav Sharma · Class 5-A · 2 homework due" ("Nothing due" at 0).
- **Show** filter: **All**, **Homework**, **Classwork**. Changing it goes back to the first page.
- **Day groups**, newest day first: a heading "Tuesday, 14 Oct" and the cards of that day (homework by the day it was posted, classwork by the day it was taught).
- **Card** (one per homework or classwork, never a link):
  - Subject and a tag: **Classwork** for classwork; **Edited** (with the time in the meta line) when the teacher changed it.
  - Title, then "Teacher name · posted time" (and "Edited 14 Oct, 3:10 pm").
  - **Due line** (homework only): **Due 14 Oct** (amber, an upcoming day), **Due today** (amber), **Was due 14 Oct** (plain). Never colour alone: the words are always there.
  - **Missed in class** (classwork only, when the server says so): a warning line with an icon. The absence reason is never shown (R38).
  - Instructions as plain text, line breaks kept (never HTML).
  - **Attachments**: kind, name and size ("Photo · Page 12.jpg · 214 KB"); a link shows its address as a link that opens in a new tab. The demo keeps names and sizes only, so a file is not a link; the line "Files open in the real app." says so.
  - **Work line** (homework only):
    - not online: **In notebook**;
    - online, nothing sent: **Submit photo** (primary); not allowed: the button is disabled and the server's reason is printed under it ("This year is closed.");
    - **Submitted** (with **Late** beside it when the work was sent after the due date) and "2 files · 14 Oct 2026, 4:05 pm" and **Upload again** (a new upload replaces the files; the teacher keeps the earlier ones);
    - **Reviewed** with "Teacher's remark: Good work" (no button, the work is closed);
    - **Redo asked** with the remark ("Teacher's remark: Write the answers again") and **Upload again** (primary).

## Rules and validation
- **Seen (HW11, D3):** after the list of a child has loaded, the page sends the ids of the cards with `seen: false` once (`POST /parent/diary/homework/seen`). A GET never changes data. An id already sent is not sent again while the page is open; a failure is silent (the cards stay shown and the next opening sends them again).
- Homework is per division and subject; the parent sees only own children's (HW17). A child of another family, or an address with a wrong `studentId`, gives the not-found state (never the list).
- Withdrawn homework is not in the list. A Closed year makes every card read only (`readOnlyReason`: "This year is closed." as a notice on top).
- The page never renders HTML. Nothing is typed here.
- 30 cards a page; **Newer** and **Older** buttons with "Page 1 of 2" move between pages.

## States to build
Loading (skeleton for the chips, then for the list); error with **Try again**; **no linked child** ("No child is linked to this mobile number. Ask the school office."); **child not found** ("This child was not found." with **Open Diary**); empty list (**No homework yet.**, **No classwork yet.** for the filter); list; refreshing (list dims, `aria-busy`); Closed year notice; each card state above (upcoming, today, past, classwork, Missed in class, Edited, notebook, nothing sent, Submitted, Late, Reviewed, Redo asked, not allowed with reason); Light and Dark; 375 / 768 / 1440 / 1920.

## Locked fields
**Notes** tab: disabled, "Comes in a later part." **Submit photo** when the server says no: disabled with its reason printed under it.

## Responsive
375: one column, chips and tabs scroll inside their own strip, each card full width, buttons full width and at least 44 px high. 768: same, wider cards. 1440 and 1920: one readable column capped at the content width. No horizontal page scroll; long titles and file names wrap.

## Accessibility
One `h1`; the day headings are `h2` and the card titles `h3`; each day is a `ul` named with its heading; the chips are a labelled tab strip with the child as the panel label; the state words (Submitted, Late, Reviewed, Redo asked, Missed in class) are text; errors use `role="alert"`; the Notes tab is a real disabled button; the focus ring is always visible.

## Home card (screen b21, parent half)
**Homework due** on a Parent's Home, under the fee and circular cards (`parts/HomeworkDueHomeCard.tsx`). It reads `getParentDiary` only. One line per child: "Aarav Sharma: 2 homework due" (a link to `/parent/diary?studentId=<id>`), "Nothing due" at 0; one button **Open Diary**. It draws nothing while loading, on an error or when the family has no child (Diary itself explains problems). "1 new note" waits for 14b-II (the field `newNotes` is 0 until then).

## Downstream
Writes one seen row per child and homework, and the Diary visit of the child (the "families that have not opened the Diary" list of the class teacher). The teacher's detail page and the Coordinator overview read the seen figures.

## Role differences
Parent only; anyone else who types the address sees "Page not found". The Student workspace has no Diary in this release (Q2).

## Exact copy
- Diary · Homework and classwork from the school. · Homework · Notes · Notes: Comes in a later part.
- Choose a child · Show · All · Homework · Classwork
- Classwork · Edited · Late · Due 14 Oct · Due today · Was due 14 Oct · Missed in class · In notebook
- Submit photo · Upload again · Submitted · Reviewed · Redo asked · Teacher's remark: {remark}
- Files open in the real app. · This year is closed.
- No homework yet. · No classwork yet. · When a teacher posts homework or classwork, it shows here.
- No child is linked to this mobile number. Ask the school office. · This child was not found. · Open Diary
- Newer · Older · Page 1 of 2 · Nothing due · {n} homework due · Homework due · Open Diary
