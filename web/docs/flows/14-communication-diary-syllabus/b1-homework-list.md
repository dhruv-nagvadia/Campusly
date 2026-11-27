# B1. Homework list

Flow folder: `14-communication-diary-syllabus` | Brief: `0-requirements-14b-diary.md` (sections 3.9, 4 HW1, HW2, HW8, HW17, 11 screen b1, 18) | Part: **14b-I Homework and the parent Diary** | Surface: responsive web, phone first for the teacher.

Role: **Teacher** and **class teacher** (tabs **Mine** and **My class**). The Principal, Vice Principal, Administrative Officer, Coordinator and Section Head open the same page as **School** (read only, no Post button); their picture is the overview (b5). **Trustees** cannot open it (they read b5 only). The server sets every flag; the page never works out a role.

Route: `/schools/:schoolId/diary/homework` (`?scope=mine|class|school`, filters in the address). Menu: Teacher **Homework**; for the others the Daily item "Homework and notes" goes to b5. API: `getHomeworkList` (`HomeworkListDto`).

## Purpose
Let a teacher see what they posted, how many parents have seen it and how many online submissions wait for them, and start a new homework or classwork. Let the class teacher see everything posted to the division, by any teacher.

## Entry and exit
- Comes from: the menu item **Homework**, the Home card **Homework to review** (b21), the result of a post (b2), a withdraw (b3).
- Goes to: b3 (a row), b2 (**Post homework**).

## Fields and content
- Title **Homework**, subtitle "What you posted to your divisions." (class teacher tab: "Everything posted to your class.", school scope: "Homework of the whole school.").
- **Tabs**: **Mine** (the teacher's own items) and, when `hasClassTab` is true, **My class** (all items of the divisions the person is class teacher or co-class teacher of). A person with neither sees no tab strip. Office and leaders have a single list, scope `school`.
- **Tiles** (two, text first): **Posted this week** (`tiles.postedThisWeek`, last 7 days, withdrawn not counted) and **To review** (`tiles.toReview`, online submissions waiting for the person; "Nothing to review" at 0).
- **Filters**: Division (`divisions`), Subject (`subjects`), Type (All, Homework, Classwork), Status (All, Posted, Withdrawn), **Week** (From and To dates of the day posted; empty shows everything), **Clear filters**. Every change goes back to page 1.
- **Cards** (one per homework or classwork, the whole card opens b3), newest first:
  - Subject, division label ("8-A"), title.
  - Tags (text always): **Classwork**, **Edited**, **Withdrawn**.
  - Due line for homework: **Due 14 Oct** (amber upcoming or today) or **Was due 14 Oct**; classwork: "Taught on 14 Oct".
  - Teacher name when it is not "mine" ("Posted by Rekha Joshi").
  - **Figures line**: "Seen by 82%" (a dash when nobody could see it), then for online homework "24/38 submitted · 6 to review · 2 late · 1 redo" (only the non-zero parts after the first), for notebook homework **In notebook**, for classwork nothing.
  - Posted time ("Posted 14 Oct, 9:12 am").
- **Post homework** (primary button, top right; a sticky button on the phone). Shown when `can.post`; otherwise disabled with `postReason` printed under it.
- **Paging**: 20 items a page, **Newer** and **Older** with "Page 1 of 3" (`total`, `page`, `pageSize`).

## Rules and validation
- Read only; nothing is typed except the filters.
- A teacher's **Mine** list contains only items they posted (a covering teacher's post stays theirs). **My class** adds the items of other teachers of the division; the cards say who posted.
- A teacher asking for scope `school` is refused (`NOT_ALLOWED`); the page never sends it for a teacher. A person who is not a teacher and asks for `mine` simply sees an empty list.
- Withdrawn items stay in the list with the tag and their figures; they open b3 read only.
- **Seen by 82%** is the whole percent of the children who could see it, cut down (HW11): it is 100 only when every child has seen it.
- `readOnlyReason` ("This year is closed.") shows as a notice on top and **Post homework** is disabled.

## States to build
Loading (tiles and card skeletons); error with **Try again**; empty for a teacher (**You have not posted any homework yet.** with **Post homework**); empty for the filters (**No homework matches these filters.** with **Clear filters**); empty class tab (**Nothing was posted to your class yet.**); list; refreshing (list dims, `aria-busy`); not allocated (`postReason` "You are not allocated to a division yet." and the button disabled); Closed year notice; Trustee or a role without the page: "You cannot open this page." (403 `READ_ONLY` or `NOT_ALLOWED` with the server's words); Light and Dark; 375 / 768 / 1440 / 1920.

## Locked fields
**Post homework** when the server says no: disabled and the reason printed under it (not a tooltip). The **School** scope has no Post button for anyone.

## Responsive
375: tiles side by side, filters in a collapsible "Filters" panel, cards full width, the Post button is a sticky bottom bar at least 44 px high. 768: filters in one row. 1440 and 1920: content capped at the content maximum, cards in a single readable column with the figures on the right. No horizontal page scroll; long titles wrap.

## Accessibility
One `h1`; the tabs are a labelled tab strip; the list is a `ul` named "Homework"; each card is one link whose name starts with the title, then the division and the due line; the figures are text; the tiles are a labelled list; errors use `role="alert"`; the focus ring is always visible.

## Downstream
Nothing is written here. A card opens b3, where reading and acting happen. A post, edit, withdraw, review or submission refreshes this list (tag `Homework`).

## Role differences
- Teacher: Mine; class teacher: Mine and My class; both with **Post homework** when allocated.
- Principal, Vice Principal, Administrative Officer, Coordinator, Section Head: School scope; leaders see their scope only (Class 6 to 10 for the Coordinator of Middle and Secondary); no Post button; the page shows a notice "Subject teachers post homework."
- Trustee, Counsellor, Receptionist, Accountant and other roles: no page (403).

## Exact copy
- Homework · What you posted to your divisions. · Everything posted to your class. · Homework of the whole school.
- Mine · My class · Posted this week · To review · Nothing to review
- Classwork · Edited · Withdrawn · Due 14 Oct · Was due 14 Oct · Taught on 14 Oct · In notebook
- Seen by {n}% · {n}/{m} submitted · {n} to review · {n} late · {n} redo
- Post homework · You are not allocated to a division yet. · Only a subject teacher can post homework.
- You have not posted any homework yet. · No homework matches these filters. · Nothing was posted to your class yet.
- Newer · Older · Page 1 of 3 · Clear filters · This year is closed. · You cannot open this page.
