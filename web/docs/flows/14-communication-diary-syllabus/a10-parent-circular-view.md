# A10. Parent: Circular view

Flow folder: `14-communication-diary-syllabus` | Brief: `0-requirements-14a-circulars.md` (sections 4 R8, R18, R43, 11 screen a10, 12) | Part: **14a-1 Circulars and staff notices** | Surface: responsive web, phone first.

Role: **Parent**. Route: `/parent/circulars/:circularId`. API: `getParentCircular` (`ParentCircularDto`) and `readParentCircular`.

The answer block for a poll or a consent form (screen a13) is built in part 14a-2: until then a poll or consent circular is shown as text only.

## Purpose
Show one circular in full and record that the family has read it.

## Entry and exit
- Comes from: A9 (a row), the Home card, a "This corrects" or "Corrected by" link on another circular.
- Goes to: back to A9 (**Back to Messages**); the linked circulars.

## Fields and content
- Breadcrumb **Messages** then the number; title as the page title.
- Tags: **Emergency**, **Withdrawn** (and any other `tag` as sent), **Poll** or **Consent form**.
- Facts: number (`CIR/26/0004`), sender ("Principal"), date and time, **For Aarav, Diya** when set.
- **Withdrawn** circular: a warning above the text: "Withdrawn by the school" and the reason ("Reason: ..."), the text stays readable.
- **Corrects**: "This corrects: <title>" as a link to that circular. **Corrected by**: "Corrected by: <title>" as a link (a Withdrawn circular points to its correction).
- **Message**: the text exactly as written, line breaks kept, long words wrap. **It is plain text: HTML is never rendered** (a `<b>` typed by the sender shows as the characters).
- **Attachments**: a list with the file name and size ("Timetable.pdf, 214 KB"). The demo keeps names and sizes only, so the files are not links; the line "Files open in the real app." says so.

## Rules and validation
- **Opening the circular calls `readParentCircular` once** for the family (any guardian opening it counts, R18). The call is made when the circular has loaded, once for each time the page opens; a failure of that call is silent (the circular is still shown and the read is recorded on the next opening).
- Asking for a circular of another family or school gives the not-found state (R43), never the text.
- A circular is never edited after sending (R8): there is no edit, delete or reply here.

## States to build
Loading skeleton; error with **Try again**; **not found** (**This circular was not found.** with **Back to Messages**); normal; Emergency; Withdrawn with reason; with Corrects and Corrected by; with attachments; without attachments; very long text and long words; Light and Dark; 375 / 768 / 1440 / 1920.

## Locked fields
Everything is read only. The attachment names are not links in the demo and the line says why.

## Responsive
375: one column, the facts stack, links wrap. 768 and wider: one readable column capped at the content maximum; the facts sit in a row. No horizontal page scroll.

## Accessibility
One `h1` (the title); breadcrumb is a `nav`; the text block is a paragraph set with preserved line breaks; the attachments are a `ul` named "Attachments"; tags are text; Withdrawn is an alert (`role="alert"` by the Alert component); focus ring visible.

## Downstream
Writes the read of the family (one row per family per circular, channel App). The staff delivery report (a3) and the Home figures of the school read it.

## Role differences
Parent only; others see "Page not found". A Student has A12.

## Exact copy
- Back to Messages · This circular was not found.
- Withdrawn by the school · Reason: <reason>
- This corrects: <title> · Corrected by: <title>
- Attachments · Files open in the real app.
