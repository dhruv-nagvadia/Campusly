# A12. Student: Notices (list and view)

Flow folder: `14-communication-diary-syllabus` | Brief: `0-requirements-14a-circulars.md` (sections 1, 4 R18, R43, 11 screen a12, 12; rule 3.1 "Student notices from class") | Part: **14a-1 Circulars and staff notices** | Surface: responsive web, phone first.

Role: **Student** (the Student workspace). Routes: `/student/notices` (list) and `/student/notices/:circularId` (one notice). Menu: Student **Notices**. API: `getStudentNotices` (`StudentNoticesDto`) and `getStudentNotice` (`StudentNoticeDto`).

## Purpose
Let a student read the notices the school sent to their class and division. Read only: the student cannot answer, reply or chat.

## Entry and exit
- Comes from: the menu item **Notices**.
- Goes to: the list opens one notice; **Back to Notices** returns.

## Fields and content
**List**
- Title **Notices**, subtitle "Notices from the school for your class."
- Rows, newest first: title, number, date and time, preview (first 140 characters), tags **Emergency** and **Withdrawn** (other `tag` as sent). No dot and no "New": a student's opening is never recorded.
- When the school has not switched notices on for the student's class (`offered` false), the page shows the server `reason` as a line (for example "Notices are shown to students from Class 6.") and no list.

**One notice**
- Title, number, sender (`senderLabel`), date and time, tags, **text** (plain text, line breaks kept, HTML never rendered), attachments as names and sizes (not links in the demo: "Files open in the real app.").
- When `note` is set (a poll or a consent form): an information line with the server text, "Your parent answers this in the parent app."
- A Withdrawn notice keeps showing with its tag.

## Rules and validation
- **No read receipt** (R18): neither the list nor a notice calls a read endpoint.
- A student sees only notices for own class and division from the class set in the rules (R43). Another notice gives the not-found state.
- Staff notices and chat are never shown.

## States to build
List: loading; error with **Try again**; not offered (reason line); empty (**No notices yet.**); list; refreshing. Notice: loading; error with **Try again**; not found (**This notice was not found.** with **Back to Notices**); normal; Emergency; Withdrawn; with note; with attachments; long text. Light and Dark; 375 / 768 / 1440 / 1920.

## Locked fields
Everything is read only. When notices are not offered, the reason is the visible line.

## Responsive
Same as A9 and A10: one column, cards full width on a phone, capped at the content maximum from 1024 up, no horizontal page scroll.

## Accessibility
One `h1`; the list is a `ul` named "Notices"; each row is one link; tags are text; the not-offered line is a status message; attachments are a `ul`.

## Downstream
Nothing is written.

## Role differences
Student only; others see "Page not found". Parents have A9 and A10; staff have the staff notices (a8).

## Exact copy
- Notices · Notices from the school for your class. · Back to Notices
- No notices yet. · This notice was not found.
- Your parent answers this in the parent app. (from the server)
- Emergency · Withdrawn
