# Documentation index

Everything about the product lives in this folder or in the three root files (`AGENTS.md`, `PROJECT_STATE.md`, `README.md`). Nothing else holds project knowledge. If you add a doc, add it here.

| Where | What | Read when |
|---|---|---|
| [../AGENTS.md](../AGENTS.md) | Entry point for any AI tool or developer: what the project is, commands, the rules that are never broken | First |
| [../PROJECT_STATE.md](../PROJECT_STATE.md) | **The only status file**: what is built, what is next, decisions, open questions, known issues | Second, and update it last |
| [rules/1-architecture.md](rules/1-architecture.md) | Stack, layers, folders, where state lives, how routing and access work | Before writing code |
| [rules/2-api-and-mock.md](rules/2-api-and-mock.md) | API contract, the simulated backend, how to add an endpoint, demo sign-in cheatsheet | Before adding an endpoint |
| [rules/3-design-system.md](rules/3-design-system.md) | Tokens, themes, shared components, layout, what every page must include | Before writing UI |
| [rules/4-code-standards.md](rules/4-code-standards.md) | Commands, TypeScript, React, styling, naming, tests | Before writing code |
| [rules/5-content-and-data.md](rules/5-content-and-data.md) | Demo names, Indian formats, copy style | Before writing text or seed data |
| [rules/6-working-process.md](rules/6-working-process.md) | How a flow is built (brief → docs → build → verify), questions, quality bar, handoff | Before starting a flow |
| [flows/README.md](flows/README.md) | Every flow in journey order, with status; Flow 1 described in full with its route table | To know what the product does |
| `flows/<n>-<name>/0-requirements.md` | The flow brief: roles, data, rules, edge cases, decisions, API contract | Before building that flow |
| `flows/<n>-<name>/<k>-<screen>.md` | One screen: fields, validation, states, exact copy, role differences | Before building that screen |
| `flows/_platform-console-later/` | Requirements for the platform console (built after the client flows) | When the console starts |
| [reference/demo-cast.md](reference/demo-cast.md) | The one cast of demo people, organizations and edge accounts | Whenever a name is needed |
| [reference/login-details.md](reference/login-details.md) | Every demo login (mobile, role, how to get the OTP, email password, authenticator) | Whenever you need to sign in as someone |
| [reference/data-dictionary.md](reference/data-dictionary.md) | Every entity and field: which flow collects it and which flows use it | When a flow adds or reads data |
| [reference/roles-and-approvals.md](reference/roles-and-approvals.md) | Role model, Home per role, maker-checker, approval catalogue and rules | When a flow has approvals or role differences |
| [reference/release8-feature-map.md](reference/release8-feature-map.md) | Map of the Release 8 prototype: shell, menus and screens per role (layout reference) | To check nothing is forgotten |
| [reference/design-partner-questions.md](reference/design-partner-questions.md) | The short list of choices the design partner (real school management) must confirm | When a flow ends in a choice only a school can answer |
| [reference/student-data-fields.md](reference/student-data-fields.md) | Student field catalogue | Flow 9 |
| [reference/design-tokens.md](reference/design-tokens.md) | How the tokens are organised (values are in `src/design/tokens.css`) | When changing tokens |
| [reference/ui-design-brief.md](reference/ui-design-brief.md) | The UI/UX redesign brief (screens, components, states, tokens); demo cast and real features win where it differs | Before restyling a screen or component |

## Keeping the docs healthy
- One topic, one place. Link instead of copying.
- A doc that becomes wrong is fixed or deleted in the same change that made it wrong.
- Status, decisions and open questions go to `PROJECT_STATE.md` only; flow briefs keep the per-flow detail.
- Dates are absolute (`2026-10-17`), never "yesterday".
