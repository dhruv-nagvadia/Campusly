# 17. Privacy notice (first sign-in)

Flow folder: `1-login-and-access` | Role: Every role | SRS: US-24-02, FR-24-02; DPDP Act 2023 section 5 (notice) | Brief Q6, Q8

## Purpose
Before first use, show a short notice of what personal data the product processes and why, and record the acceptance.

## Entry and exit
- Comes from: 2 Enter OTP (first sign-in, or the notice version changed)
- Goes to: 13 Parent consent (parents), then 3 Choose workspace or the role home

## Fields and content
- Title and a short summary in sections: what we collect, why, who sees it, how long we keep it, your rights (access, correction, erasure, grievance)
- Link to the full notice; grievance officer contact
- Version and date line
- "Draft: legal review pending" tag on the text until it is confirmed
- Buttons: I agree, Sign out

## Rules and validation
- Stored: person, notice version, language, accepted at, device, method (OTP session)
- A new version is asked again at the next sign-in
- Signing out without agreeing leaves the account unused; nothing else is processed

## States to draw
Web (Auth layout), mobile, updated-version banner.

## Exact copy
- Updated: "We updated our privacy notice on <date>. Please read and agree to continue." (drawn with 1 Dec 2026, version 1.1)
- Sections (draft summary copy, legal review pending):
  - What we collect: "Your name, mobile number and the school records your role needs, such as attendance, marks and fees."
  - Why we use it: "To run school work: attendance, fees, results, transport and messages from the school."
  - Who sees it: "Your school, and Campusly as the service provider that runs the app for the school. We never sell your data."
  - How long we keep it: "While you are linked to the school, and after that only as long as school record rules require."
  - Your rights: "See, correct or erase your data, withdraw consent, name someone to act for you, and raise a complaint." (DPDP Act sections 11-14)
- Meta: "Grievance officer: privacy@demo-school.example" / "Version 1.0 · 9 Oct 2026"

## Components
Auth layout or mobile frame, Card, Link, Button, Badge.

## Research notes
Most DPDP Rules 2025 apply from 13 May 2027; the notice and versioned consent are designed in from the start.
