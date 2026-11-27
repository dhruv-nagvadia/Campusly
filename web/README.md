# Campusly

School ERP for Indian schools (CBSE and GSEB), multi-tenant: Platform → Organization (Trust) → School. This is the web app, built as a production-close **React + Redux** front end with a **simulated backend** that runs in the browser and follows the real REST contract.

## Run it
```bash
npm install
npm run dev
```
Open http://localhost:5173. Click the wrench button (bottom left) for the dev panel: it shows the OTP "SMS" messages, demo accounts and a reset button.

Try: sign in with `98250 20002` (Priya Nair, Trustee), read the code in the dev panel, accept the privacy notice, land on Home. Email accounts use the password `Demo@12345`. More accounts: [docs/reference/demo-cast.md](docs/reference/demo-cast.md).

## Scripts
| Script | Does |
|---|---|
| `npm run dev` | Dev server with the simulated backend |
| `npm run check` | Typecheck, lint, design-token check and tests |
| `npm run build` | Typecheck + production build |
| `npm test` | Unit and component tests |

## Switch to a real backend
Copy `.env.example` to `.env.local`, set `VITE_API_MODE=http` and `VITE_API_URL`. No app code changes. See [docs/rules/2-api-and-mock.md](docs/rules/2-api-and-mock.md).

## Where to read next
[AGENTS.md](AGENTS.md) (rules and structure) · [PROJECT_STATE.md](PROJECT_STATE.md) (what is built, what is next) · [docs/README.md](docs/README.md) (all docs).
