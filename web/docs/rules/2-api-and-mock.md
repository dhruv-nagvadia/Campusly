# 2. API contract and the simulated backend

## The contract
- Endpoints are REST-style paths under one base (`/api/v1` in real mode): `POST /auth/otp/request`, `GET /auth/session`, ...
- Request and response **types live in `src/api/dto/*.ts`**, one file per area. They are the contract: the mock and a future server both obey them.
- Every endpoint is declared once in `src/api/endpoints/<area>.ts` with `baseApi.injectEndpoints`. Pages use only the generated hooks (`useVerifyOtpMutation`, ...), never `fetch`.
- Errors have one shape (`ApiErrorBody`): `{ code, message, fields?, details? }` with an HTTP status.
  - `code` is stable and machine-readable (`OTP_INVALID`, `ACCOUNT_LOCKED`, `NO_ACCOUNT`).
  - `message` is the sentence the user can see (see copy rules in [5-content-and-data.md](5-content-and-data.md)).
  - `fields` maps a form field name to its message (use `applyFieldErrors` in `src/lib/forms.ts`).
  - `details` carries numbers such as `retryAfterSec`, `triesLeft`.
- Auth: `Authorization: Bearer <token>`. A 401 on a request that carried a token dispatches `sessionEnded(reason)` and the guards send the person to "Session expired".
- Lists use `Paged<T>` (`items, total, page, pageSize`) and `PageQuery` (`page, pageSize, search`) once a flow needs them.

## One switch: `src/api/baseQuery.ts`
`VITE_API_MODE=mock` (default) sends each request to `handleMockRequest` (loaded lazily). `http` uses `fetch` against `VITE_API_URL` and adds `Authorization`, `X-Device-Name`, `X-Device-Platform`. This is the only file that knows the difference.

## The mock backend (`src/mock`)
| File | Job |
|---|---|
| `db.ts` | Record types of the in-memory database; `getDb`, `saveDb`, `resetMockDb`, `useFreshMockDb` (tests) |
| `seed.ts` | The demo cast and starting data; `DB_VERSION` (bump when the seed shape changes, old saved data is dropped) |
| `server.ts` | Route table (`route(method, pattern, handler)`), latency, `failNextRequest`, `requireSession` |
| `services.ts` | Business rules shared by handlers: OTP limits, rate limits, sessions, workspaces, messages outbox, security events |
| `handlers/<area>.ts` | One file per API area, registered in `handlers/index.ts` |
| `http.ts` | `HttpError` and helpers (`badRequest`, `forbidden`, `notFound`, `tooMany`) |
| `totp.ts` | Simulated authenticator codes for the console |

### Rules for mock handlers
1. **Same rules as production.** Validation, limits, lock-outs, permissions and statuses are enforced in the handler, not in the page. A page may validate for speed; the handler is the truth.
2. **Shared zod schemas.** Import them from `src/lib/validation.ts` so form and server cannot drift.
3. **Realistic failures.** Wrong input → 400 with `fields`; no access → 403/404 (same text for "missing" and "no access" where leaking existence is a risk); too many tries → 423/429 with `retryAfterSec`.
4. **No leaks.** Responses are JSON round-tripped; a handler can never hand out live references. Never return a password, secret or full mobile number to the browser unless the real API would.
5. **Side effects are recorded.** SMS, WhatsApp and email go to the outbox (`sendMessage`), important actions to the security/audit events (`logEvent`). The dev panel shows the outbox, so OTPs can be read there.
6. **Latency.** 250–700 ms by default (`VITE_MOCK_LATENCY=min,max`), so loading states are real. Tests set it to 0.
7. **Persistence.** The database is saved to `localStorage` after every request. "Reset demo data" in the dev panel restores the seed. **Storage budget:** the saved database is packed (`src/mock/storeCodec.ts`) because a browser keeps only about 5 million characters per origin; `src/mock/storageBudget.test.ts` fails when the packed fresh seed passes 1.2 million characters or the plain seed 6 million, so a flow that generates a lot of history must generate less (never raise the limits). If a save is refused the shell shows "Changes in this demo are not being saved".
8. **Dates and money.** Store ISO strings and integer paise or rupees as the flow's brief says; format only in the UI (`src/lib/format.ts`).

### Adding an endpoint (checklist)
1. Types in `src/api/dto/<area>.ts`.
2. Endpoint in `src/api/endpoints/<area>.ts` (query or mutation, `providesTags` / `invalidatesTags` for cache).
3. Handler in `src/mock/handlers/<area>.ts` (+ seed data if needed, bump `DB_VERSION` if the shape changed).
4. A test in `src/mock/<area>.test.ts` for the rules (happy path, each failure, each limit).
5. Document the endpoint in the flow's `0-requirements.md` ("API contract" section).

## Dev tools
`src/dev/DevTools.tsx` (floating wrench button, bottom left) shows: messages sent (read OTPs here), the console authenticator code, demo accounts, and actions: fail the next request, slow network, reset data. It loads only when `API_MODE === 'mock'` and (`npm run dev` or `VITE_SHOW_DEV_TOOLS=true`).

## Demo sign-in cheatsheet
Mobile + OTP: enter a demo mobile from [demo-cast.md](../reference/demo-cast.md), read the code in the dev panel. Email accounts use password `Demo@12345`. Console admin: `nikhil.verma@campusly.example` (code from the dev panel). Edge accounts: 9825080001 (only a suspended organization), 9825080002 (one active, one suspended), 9825080003 (left), 9825070001 (shared parent/student number). Invite links: `/invite/inv_valid`, `inv_expired`, `inv_revoked`, `inv_accepted`. Reset links: `/reset-password?token=reset_valid` or `reset_expired`.
