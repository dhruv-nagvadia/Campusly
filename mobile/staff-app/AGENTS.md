# Campusly Staff (React Native CLI)

Phone app for every school role (Principal as the Management app, teacher, office, cashier, driver). Sister app: `../family-app`. Web app and all product docs: `../../web` (read `web/AGENTS.md` for the product rules: demo names only, every state built, role differences real).

**Code structure: follow `../CODE_STRUCTURE.md` exactly** (screen folders with `Name.tsx`, `types.ts`, `styles.ts`, `index.ts`, `useName.ts`, `validation.ts`; `@/` imports; theme from `@/utils/Theme`).

## Stack
- **React Native CLI 0.86.3** (no Expo; decided 2026-11-26). 0.86 is the newest version that runs on Node 20.19.4+; 0.87 and later need Node 22. Do not upgrade without checking Node first.
- TypeScript (strict). Native projects: `ios/CampuslyStaff.xcworkspace`, `android/`.
- Navigation: React Navigation (native stack + bottom tabs). Icons: `@react-native-vector-icons/ionicons`.
- State: Redux Toolkit; server data only through RTK Query (`src/redux/api/<feature>/`).
- Backend: simulated. `src/mock` answers every request with static demo data (`mockBaseQuery`). Swap to `fetchBaseQuery` when the real server exists; screens do not change.
- `@/` imports: `babel-plugin-module-resolver` (babel.config.js) + `paths` in tsconfig.json.

## Commands
```bash
npm install
npm run pods         # iOS only, after installing a package with native code (cd ios && pod install)
npm start            # Metro bundler (port 8081)
npm run ios          # build and open on the iOS simulator (second terminal)
npm run android      # build and open on an Android emulator or device
npm run typecheck    # tsc --noEmit
npm run lint
```
Run typecheck and lint before saying a task is done.
- New icon set or font: run `npm run icons:ios` (adds it to Info.plist), then rebuild.
- Port 8081 busy: `npm start -- --port 8082`, then in the app open the dev menu (Cmd+D on the simulator) > Configure Bundler > localhost:8082.

## Map key
The route map uses CARTO tiles with a key from `src/config/mapKeys.ts` (not committed). After cloning, copy `src/config/mapKeys.example.ts` to `src/config/mapKeys.ts` and add a free key from https://carto.com/basemaps/apikey (empty key = plain OpenStreetMap tiles).

## Demo sign-in
Principal Kiran Desai `98250 30001`, teacher Isha Menon `98250 50001`, cashier Hiral Modi `98250 40005`, driver Suresh Rana `98250 60002`. The code is always `123456` and shows as a "Demo SMS" on the code screen.
Skip sign-in while developing: set `DEMO_SIGN_IN_MOBILE` in `src/dev/devConfig.ts` (keep it `''` when committing).
Deep links: `campusly-staff://` + home, attendance, approvals, school-attendance, collection, collect?studentId=stu_aarav, receipts, homework, chat, trip, my-attendance, leave, notifications, notices, timetable, punch, leaves, receipt/rc_412, approval/apr_01, class/c_6a, settings.

## Where things are
```
index.js                 registers src/App
src/App.tsx              providers + navigator
src/navigation           RootNavigator, MainTabs, tabConfig (tabs per role), tabScreens, linking, param types
src/screens/<feature>/   one folder per screen
src/components/          shared UI
src/redux                store, hooks, session slice, api/<feature>
src/mock                 simulated backend: data, db, route handlers
src/utils                Theme (Color, Tone, FontSize, Spacing, Radius, Size), Constants, formatters, helpers
src/dev                  development-only helpers (devConfig, demo auto sign-in)
```
Built screens (2026-11-28), no placeholders left:
- Teacher: Home (attendance alert, my attendance card, class, Today, timetable), Attendance (P/A/L), Homework (list, give homework form, per-student detail with check), Chat with parents (threads, thread; parent replies after a few seconds), timetable week.
- Principal: Home, Approvals (detail, approve, return with remark), School attendance (week chart, classes, absentees with call), Collection (by mode, week chart, receipts).
- Cashier: Collect fees (success screen), Collection (cash in hand, hand over), Receipts (search, mode filter, detail, share, print).
- Driver: Trip (stops, picked up or absent, reached next stop, SOS), Attendance (punch in/out), Leave.
- Everyone: punch in/out, leave balance and apply (goes to the Principal's Approvals and back), staff notices, notifications, More, language and alerts.
The mock db is shared by all roles in one app run, so a leave applied as the teacher shows up for the Principal after switching demo accounts.