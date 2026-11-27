# B5. Homework overview

Flow folder: `14-communication-diary-syllabus` | Brief: `0-requirements-14b-diary.md` (sections 3.9, 4 HW15, 11 screen b5, 18) | Part: **14b-I Homework and the parent Diary** | Surface: responsive web.

Role: **Coordinator** and **Section Head** (the classes in their scope), **Vice Principal**, **Principal** (the whole school), **Administrative Officer** and **Trustees** (the whole school, read only: no download). Teachers, Counsellor, Receptionist, Accountant and other roles do not get the page (403 `NOT_ALLOWED`). The server sets `scopeLine`, `can` and `readOnlyReason`.

Route: `/schools/:schoolId/diary` (the tab **Homework**; `?date=`, `?classId=`, `?subjectId=`, `?page=`). The tabs Notes, Check and Behaviour arrive in 14b-II and 14b-III and are not drawn now. Menu: the Daily item "Homework and notes" (a Trustee reaches it from the Trust menu). API: `getHomeworkOverview` (`HomeworkOverviewDto`), `exportHomeworkRegister`.

## Purpose
Let a leader see in one page whether divisions are getting homework, whether parents are seeing it, whether online work is coming in, and which divisions have gone quiet.

## Entry and exit
- Comes from: the menu, the Home card **Divisions with no homework** (b21).
- Goes to: b3 (a row of the latest table), b1 is not linked (a leader has the same list in scope `school`), the Diary rules (b15, **Diary rules** link when `can.openRules`).

## Fields and content
- Title **Diary**, subtitle "Homework of the last five working days." and `scopeLine` ("Your scope: Middle and Secondary (Classes 6 to 10)") when set.
- **Date** (a date picker, default today, not after today): the last working day of the window; changing it reloads. A date in the future is refused (`FUTURE_DATE`) and the picker does not allow it.
- **Filters**: **Class** (`classes`) and **Subject** (for the latest table). **Clear filters**.
- **Tiles** (four, text first):
  - **Posted in 5 days**: the number of Homework items (classwork and withdrawn items are not counted).
  - **Seen by parents**: the average of the items' seen percent, whole percent ("68%"; a dash when there is nothing to measure).
  - **No homework in 3 days**: the number and, under it, the division names ("5-B, 8-B"); only classes expected to get homework (Class 1 and above by the rule). "Every division has posted" at 0. The 3 is the rule `noHomeworkDays`.
  - **Online submissions**: "148 of 220 submitted" (submitted over the children expected, online homework only); hidden when no homework in the window takes online work.
- **Homework by division and day** (table): one row per division in scope, one column per working day (`days`, "Mon 19"), each cell the number of Homework items posted that day, then **Total**. A division with `expected` false (Nursery, Jr KG, Sr KG) is greyed with "Not expected". A zero in an expected division is shown as "0" with an amber text mark, never colour alone. The sticky first column holds the division.
- **Latest homework** (table, 20 a page): Posted on, Class, Subject, Title, Teacher (`postedBy`), Due date, **Seen** (percent), **Submitted** ("24/38 submitted" or "In notebook"), and the tags Edited and Withdrawn. A row opens b3. **Newer** and **Older**.
- **Download homework register** (`can.export`, the Principal, Vice Principal, Coordinator and Section Head in scope): the server builds the CSV with the same filters and the page saves it ("The register was downloaded."). The download is logged. The Administrative Officer and Trustees do not see the button; `readOnlyReason` says why ("Trustees can read the overview but not change anything.").
- **Diary rules** link (`can.openRules`, the Principal and the Administrative Officer): opens b15.

## Rules and validation
- Read only except the download and the filters.
- A Coordinator or Section Head sees only the classes in their scope; the tiles, the table and the latest list all follow it. The Principal, Vice Principal, Administrative Officer and Trustees see all classes (HW15). Other schools never appear.
- The window is the last five **working** days up to the chosen date (Sundays, holidays and weekly offs are skipped); the columns follow it.
- Seen percent is the whole percent of children who could see the item, cut down; the tile averages those percents.
- Errors: 400 `FUTURE_DATE` "Choose today or an earlier day." (the page keeps the last good date); 403 `NOT_ALLOWED` "Your role cannot open the homework overview."; no current year: 404 "There is no current academic year."
- The page never renders HTML; titles are text.

## States to build
Loading (tile and table skeletons); error with **Try again**; no current year (the 404 message); empty window (**Nothing was posted in these five days.** with the tiles at 0); no homework tile rows at 0; table with a Not expected row; latest table empty for the filters (**No homework matches these filters.**); read only roles (no download, reason shown); download busy and its success toast; Light and Dark; 375 / 768 / 1440 / 1920.

## Locked fields
**Download homework register** and **Diary rules** are hidden for the roles that never have them; nothing on this page is disabled with a reason except the date picker's future days.

## Responsive
375: tiles two by two; the by-division table scrolls inside its own region with the division column sticky; the latest table becomes cards (title, class and subject, teacher, due, seen, submitted); filters in a collapsible panel. 768: tiles in a row of four; tables with horizontal scroll inside their region only. 1440 and 1920: both tables full width, content capped at the content maximum. No horizontal page scroll.

## Accessibility
One `h1`; tiles are a labelled list; both tables have captions, header cells with scope and the sticky column is still the row header; "Not expected" and the zero marks are text; the date picker has a visible label; the download button names what it saves; errors use `role="alert"`.

## Downstream
Nothing is written except the logged download. Posting, withdrawing and reviewing refresh the figures (tag `Homework`).

## Role differences
- Principal, Vice Principal: whole school, download, Principal also Diary rules.
- Coordinator, Section Head: their scope, download, scope line.
- Administrative Officer: whole school, no download, Diary rules (edit).
- Trustee: whole school, no download, no rules link, a read only line.
- Anyone else: "You cannot open this page."

## Exact copy
- Diary · Homework of the last five working days. · Your scope: {scope}
- Posted in 5 days · Seen by parents · No homework in 3 days · Every division has posted · Online submissions · {n} of {m} submitted
- Homework by division and day · Total · Not expected · Latest homework
- Posted on · Class · Subject · Title · Teacher · Due date · Seen · Submitted · In notebook · Edited · Withdrawn
- Download homework register · The register was downloaded. · Diary rules · Clear filters · Newer · Older
- Choose today or an earlier day. · Nothing was posted in these five days. · Trustees can read the overview but not change anything.
