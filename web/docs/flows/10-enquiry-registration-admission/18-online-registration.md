# 18. Online registration and payment

Flow folder: `10-enquiry-registration-admission` | Brief: `0-requirements.md` | SRS: Phases 14 | Surface: parent mobile web page (390 x 844), no sidebar

Role: Parent

## Purpose
Register the child and pay the registration fee from home.

## Entry and exit
- Comes from: registration link (WhatsApp)
- Goes to: confirmation

## Fields and content
- OTP, form prefilled from enquiry (child, class, parents, address, previous school), age check, fee and refund rule, Pay and register
- Result: application number and receipt

## Rules and validation
- Same required fields as desk form
- Payment failure keeps the form; reminder sent
- RTE quota not shown (no fee)

## States to draw
Form, Age below minimum (desk only message), Pay, Success, Payment failed.

## Locked fields
- None

## Exact copy
- Registration
- Pay Rs <amount> and register
- Registered. Application no. <no.>
- Payment failed. Your details are saved. Try again.

## Components
Text field, select, date field, alert, button, progress.

## Research notes
Brief sections 3 to 9; SRS Phases 14 and 15.

## Built (2026-10-18)
Route `/admission/register/:token` (open; the token is the enquiry id), page `src/features/admissions/public/PublicRegistrationPage.tsx`, shared parent frame. Step 1: the same fields as the desk form without quota and fee choices (prefilled from the enquiry; the age line is worked out on the page; a child below the minimum age cannot continue and is told to visit the school office). Step 2: a 6-digit code sent to the enquiry mobile, the fee line, and the button "Pay Rs <amount> and register" ("Register" when the school has no fee), Send a new code, Edit the details. Success: "Registered. Application no. <no.>", the receipt line and "Upload papers". Payment failure: "Payment failed. Your details are saved. Try again." and the form is kept. States: closed ("Admissions are closed. Please contact the school."), already registered (application number and "Upload papers"), link not valid, loading, error with retry. Questions: QD1, QD6.
