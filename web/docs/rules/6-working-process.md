# 6. Working process

How a flow is built, and how work is handed from one person or AI tool to another.

## Source of truth
- Product scope: the SRS (68 phases) `https://claude.ai/artifact/GitBF4DzsJvRrTLDLiu3h5`.
- Layout and role-menu reference: the Release 8 prototype `https://claude.ai/artifact/8EjPR2fVFnNRyMMuhN5kD4`, summarised in [release8-feature-map.md](../reference/release8-feature-map.md). It is a **layout reference only**: fields, copy, validation and states come from our research (the flow briefs). Every deliberate difference is logged in PROJECT_STATE.md under "Decisions".
- Current state of the build: `PROJECT_STATE.md` (root). It is the only status file.

## Order of work: one flow, one role at a time
Flows are built in journey order ([flows/README.md](../flows/README.md)). For each flow:
1. **Brief** (`docs/flows/<n>-<name>/0-requirements.md`): purpose, roles, upstream, data collected (field table), downstream uses (with SRS phase numbers), documents, business rules and statuses, India legal needs, edge cases, **API contract**, open questions with status. Every item has a source (SRS, law, comparable product). No assumptions.
2. **Data dictionary**: add or update the entities in [data-dictionary.md](../reference/data-dictionary.md) so nothing is collected twice and later flows never find a missing field.
3. **Screen docs** (`<screen no>-<screen-name>.md`): who sees it, purpose, entry and exit, fields, rules and validation, states, exact copy, role differences. A screen doc exists before its page is built.
4. **Build**: types and endpoints → mock handlers and seed → rules tests → pages → menu entries switched from `/planned/...` to the real route.
5. **Verify**: while building run only the tests of this flow (`npm run test:flow -- <n>`, mapping in `scripts/test-flow.mjs`; add new test files there); when the whole flow is done run `npm run check` (every flow's tests in turn, each in its own process) and `npm run build`, then click through the flow in the browser (dev panel gives OTPs), in Light and Dark.
6. **Close**: update PROJECT_STATE.md (flow status, what exists, decisions, known issues, next steps) in the same change.

Screen numbers restart at 1 inside each flow. Flow numbers are plain (1, 2, 10, 10b).

## Confusion is a question, not a decision
Any gap, conflict or doubt (SRS gap, legal question, unclear data ownership, a rule that clashes with another) is reported to the user right away as its own clearly marked question. Never decide silently, never bury it in a long update. Work that does not depend on the answer may continue. Open questions live in the flow brief (status: open or answered with date and answer) and are summarised in PROJECT_STATE.md. A question that only real school management can answer is also added as one line to [../reference/design-partner-questions.md](../reference/design-partner-questions.md) (only those; do not copy the discussion).

## Quality bar: production-close
- Real validation messages, field lengths, limits and statuses; every state a user can reach is built.
- Role differences are real (hidden, or disabled with a reason line).
- Maker and checker: whoever raises a request can never approve it; a Principal as maker goes to a Trustee.
- Sensitive actions log an audit event in the mock (`logEvent`).
- Definition of done for a screen: its doc exists and matches; uses only the shared kit and tokens; works in Light and Dark; keyboard usable; responsive at 375, 768, 1440 and 1920 (hard rule, design-system file); loading, empty, error and validation states present; the rule tests pass; `npm run check` and `npm run build` are green.

## Handoff rules (so another AI tool or developer can continue)
1. Read in this order: `AGENTS.md` → `PROJECT_STATE.md` → `docs/README.md` → the rule files → the current flow's brief and screen docs.
2. Update `PROJECT_STATE.md` at the end of every work session, even when stopped mid-flow: what was done, what is half-done (file names), what is next, anything blocking.
3. Keep the tree clean: no scratch files, no duplicate docs, no notes outside the structure in `docs/README.md`. If a doc becomes wrong, fix or delete it in the same change.
4. Do not publish pages or artifacts of the app unless the user asks.
5. Commit messages (when git is used): imperative, one flow per commit where possible, e.g. "Flow 1: add devices page and tests".

## Decisions already made (carry forward)
Listed with dates in PROJECT_STATE.md → Decisions. Do not re-ask them.
