# A11. Public circular link page (no sign-in)

Flow folder: `14-communication-diary-syllabus` | Brief: `0-requirements-14a-circulars.md` (sections 4 R15, D7, D8, 11 screen a11, 12) | Part: **14a-1 Circulars and staff notices** | Surface: responsive web, phone first, one narrow column (the same frame as the Flow 10 public pages).

Role: **nobody is signed in**. The page is for a guardian who taps the link in a WhatsApp, SMS or email message. Route: `/c/:token`. API: `getPublicCircular` (`PublicCircularDto`).

## Purpose
Let a guardian read the text of a circular from the link in a message, without an account. Opening the link records a read for that guardian on the channel of the link (the server does it; this page does nothing extra). Answering a poll or a consent form, and attachments, need the app.

## Entry and exit
- Comes from: the link in a WhatsApp, SMS or email message (the token is per guardian, long and random; it carries no name of a child).
- Goes to: the **Privacy notice** link in the footer. There is no sign-in button and no link into the app: the page only says to open the app.

## Fields and content
- Top of the page: the Campusly logo and the **school name**.
- Card: the circular **title** as the heading, the date and time sent, the tags **Emergency** and **Withdrawn** (and any other `tag` as sent), the **text** (plain text, line breaks kept, HTML never rendered).
- When `appNote` is set (a poll, a consent form, or a circular with attachments): an information line with the text from the server, "Open the app to read the attachment and answer."
- A **Withdrawn** circular still shows its text with the tag, so that the guardian sees the school has taken it back.

## Rules and validation
- Read only. The page asks for nothing and stores nothing.
- No data about the family, the child, the sender or the audience is shown (D7): only what `PublicCircularDto` holds.
- A token that does not exist, was revoked or belongs to no circular shows the **invalid link** state and **no data at all** (no title, no school name): 404 style.

## States to build
Loading (skeleton inside the card); **invalid link** (**This link is not valid.** with a line "Ask the school office to send it again."); network or server error (error line with **Try again**, no data); normal; Emergency; Withdrawn; with `appNote`; long text; Light and Dark; 375 / 768 / 1440 / 1920.

## Locked fields
None: everything is read only.

## Responsive
One column of the token width (the auth card width), centred, 16 px gutter on a phone; no horizontal page scroll at any width. Long words wrap.

## Accessibility
One `h1`; tags are text; the note is an information alert; the footer link has a visible focus ring; the invalid state is announced.

## Downstream
The server records a read (channel of the link) for that guardian and family when the page is first opened.

## Role differences
None: open to everyone who has the link.

## Exact copy
- This link is not valid. · Ask the school office to send it again.
- Open the app to read the attachment and answer. (from the server)
- Emergency · Withdrawn · Privacy notice
