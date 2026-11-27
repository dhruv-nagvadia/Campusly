# 16. Who is using the app?

Flow folder: `1-login-and-access` | Role: Parent, Student | SRS: Phase 34 US-34-03, FR-34-03 | Brief Q3

## Purpose
One mobile number belongs to both a student login and a parent. After the OTP, the person picks who is using the app.

## Entry and exit
- Comes from: 2 Enter OTP (mobile app only, when the number is both a student sign-in mobile and a guardian mobile)
- Goes to: Student Today (Student app), or 18 App unlock and then Parent home

## Fields and content
- Large cards: one per student (photo, first name, class and division) and one for the parent (name, "Parent of <children>")
- Note under the parent card: "Needs your phone lock"
- Sign out link

## Rules and validation
- The parent side always needs the phone lock or a fresh OTP (18)
- The student side opens only the student workspace (the FR-34-10 server refusals still apply)
- Two children with logins on one number: one card per child

## States to draw
One student + parent, two students + parent, student login Blocked (card disabled with the reason).

## Exact copy
- Title: "Who is using the app?" (subtitle: school name)
- Intro: "This number is linked to a student login and a parent. Choose who is using the app now." (two students: "linked to two student logins and a parent")
- Student card: name, "Student · Class 5-A"; parent card: name, "Parent of Aarav" / "Parent of Aarav and Diya", note "Needs your phone lock"
- Paused student card: subtitle ends "· Login paused", no chevron, Warning alert below it
- Footer: Sign out (Ghost button)
- Blocked: "Your school has paused your login. Ask your class teacher."

## Components
List item cards, Avatar, Badge, Button; mobile layout 390 × 844.

## Research notes
Family-shared phones are common. The lock keeps fees, chat and notes to parents away from the child.
