# 11. Principal decision

Flow folder: `10-enquiry-registration-admission` | Brief: `0-requirements.md` | SRS: Phases 15 | Surface: client web staff app (1440 x 900), with sidebar (School level)

Role: Principal, Trustee

## Purpose
Decide with the child, documents, interaction and seats in front of you.

## Entry and exit
- Comes from: 10 or Approvals
- Goes to: 12 Offer, 14 Waitlist

## Fields and content
- Side panel: summary, seat available for class, age relaxation line, interaction remarks
- Options: Approve (offer validity days), Waitlist (reason), Reject (reason)
- Management quota: after Approve shows "Sent to Trustee for approval"

## Rules and validation
- Only Principal decides; Trustee Owner or Approver decides management quota after Principal
- Reject needs a note
- Approve blocked when no seat except RTE within reserved
- Age relaxation shown for decision

## States to draw
Default, No seat (Approve Disabled), Management quota, Reject needs note (static), Decided.

## Locked fields
- Approve: Disabled with reason "No seat in Class <n>"

## Exact copy
- Decision
- Approve and send offer
- Waitlist
- Reject
- Sent to Trustee for approval.

## Components
Side panel, radio or segmented control, textarea, alert, badge, button.

## Research notes
Brief sections 3 to 9; SRS Phases 14 and 15.

## Built (2026-10-18)
Opens from screen 10 as a side panel (`src/features/admissions/parts/DecisionDrawer.tsx`, button "Decision"; only the Principal, or a Trustee Owner or Approver for a management quota child, sees it enabled). Summary: child, class, quota, age, papers verified, interaction result and remarks, seat in the class (free count or "No seat"), RTE reserved seats free. If an age relaxation was asked, the reason and Grant or Refuse. Options Approve, Waitlist, Reject. Approve is disabled with the reason ("No seat in Class <n>", or "No reserved RTE seat is free in <class>.") unless the child is RTE inside the reserved seats. Approve shows the offer letter fields (screen 12) and the button "Approve and send offer"; for a management quota child the Principal sees "Management quota: after you approve, the Trustee approves before the offer is sent." and afterwards the toast "Sent to Trustee for approval."; the Trustee sees the Principal's note and can approve (the Principal's terms are used) or reject. Waitlist and Reject need a reason of 5 characters or more (static error until typed). After the decision the panel closes and the detail page shows it. Questions: QD3.
