# 21. Page not found

Flow folder: `1-login-and-access` | Role: Anyone | SRS: SRS Phase 1, US-01-06 | Artifact: Release 8 `V.notfound` ("Page not found", Go home)

## Purpose
Shown for a link that does not exist or that the signed-in person may not open. It never says which of the two it is, so it does not reveal that a page exists (US-01-06: non-admins who open the console get "Page not found").

## Entry and exit
- Comes from: an old or mistyped link, a console link opened by a non-admin, a record the person's role cannot see
- Goes to: the role's Home or landing screen (Go to home); Sign out when not signed in goes to 1 Sign in

## Fields and content
- Big "404" mark, title, one sentence, primary button
- Shell of the signed-in role is kept so the menu still works; when signed out the plain auth layout is used

## Rules and validation
- Same screen for "missing" and "no access"
- No record names, ids or role names in the text

## States to draw
Signed in (inside the shell), signed out (auth layout).

## Exact copy
- Title: "Page not found"
- Text: "This page does not exist, or you do not have access to it."
- Button: "Go to home"

## Components
Empty state, button, the role's shell or the auth layout.
