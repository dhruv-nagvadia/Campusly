# 1. Welcome and setup checklist

Flow folder: `3-owner-first-run` | Brief: `0-requirements.md` | SRS: Phase 2 | Surface: client web staff app (1440 x 900), with sidebar | Role: Owner, Full access

## Purpose
First screen after the Owner signs in during the trial. Shows what is done and what is next so the Owner is never lost. Each row says why it matters.

## Entry and exit
- Comes from: flow 2 screen 8 Welcome; flow 1 owner first sign-in; Home
- Goes to: 2 Trust profile, 4 Trust documents, 6 Data processing agreement, 7 Governance members, flow 4 Create school

## Fields and content
- Greeting with Trust name and a Trial badge ("Trial, 14 days left"); progress bar "x of 6 done"
- Rows (status badge, one-line Why, action button):
  1. Trust profile. Why: "Receipts and certificates carry these legal details." Button "Complete profile"
  2. Governance members. Why: "Give each trustee the right access." Button "Invite members"
  3. Branches (schools). Why: "Everything else belongs to a school." Button "Create school" (flow 4); locked until Trust profile and agreement are done
  4. Trust documents. Why: "Collected once and reused for payment gateway checks." Button "Upload documents"
  5. Data processing agreement. Why: "The law needs a contract between your Trust and us." Button "Read and accept" (Owner only)
  6. First school Live. Why: "Schools go Live when the UDISE code and setup are ready." Button "Open school" (flow 4 Mark Live); locked until a school exists
  (Updated 2026-10-10 by the flow 8 answer: SRS four steps plus the agreement plus First school Live. The same six rows are the Trust-level card of the flow 8 Setup screen.)
- Help card: support contact

## Rules and validation
- Percentage = done steps / 6. Governance members counts done when at least one member besides the Owner is invited, or the Owner chooses "Skip for now".
- Locked row shows a lock and the reason, no button.
- Approver and View only see the list read-only with the banner "You have view-only access."
- When unpaid and blocked (flow 2 screen 14), buttons are disabled.

## States to draw
Default (nothing done), partly done, all done, locked row, read-only role.

## Exact copy
- Title: "Set up {Trust name}"
- Subtitle: "Finish these steps to start your first school."

## Components (as drawn)
Setup bar (no sidebar, rule 8), progress bar, card, list item rows (title, one-line Why, status badge, chevron; the whole row is the action). States drawn: Default (0 of 5), Partly done (2 of 5), All done (4 of 5, First school Ready).

## Research notes
SRS FR-02-16 (setup progress shown to Owner and platform admin), US-02-01. Agreement from flow 2 decision (accepted online in flow 3).
