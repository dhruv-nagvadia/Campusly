# Campusly Family (React Native CLI)

Phone app for parents and students of a Campusly school. Sister app: `../staff-app`. Web app and all product docs: `../../web` (read `web/AGENTS.md` for the product rules: demo names only, every state built, role differences real).

**Code structure: follow `../CODE_STRUCTURE.md` exactly** (screen folders with `Name.tsx`, `types.ts`, `styles.ts`, `index.ts`, `useName.ts`, `validation.ts`; `@/` imports; theme from `@/utils/Theme`).

## Stack
- **React Native CLI 0.86.3** (no Expo; decided 2026-11-26). 0.86 is the newest version that runs on Node 20.19.4+; 0.87 and later need Node 22. Do not upgrade without checking Node first.
- TypeScript (strict). Native projects: `ios/CampuslyFamily.xcworkspace`, `android/`.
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
The school bus map uses CARTO tiles with a key from `src/config/mapKeys.ts` (not committed). After cloning, copy `src/config/mapKeys.example.ts` to `src/config/mapKeys.ts` and add a free key from https://carto.com/basemaps/apikey (empty key = plain OpenStreetMap tiles).

## Demo sign-in
Mobile `98250 70001` (Nirav Sharma, parent of Aarav Sharma, Class 5-A). The code is always `123456` and shows as a "Demo SMS" on the code screen.
Skip sign-in while developing: set `DEMO_SIGN_IN_MOBILE` (and `DEMO_SIGN_IN_PROFILE`: `usr_nirav` parent or `usr_aarav` student) in `src/dev/devConfig.ts`; keep them `''` when committing.
Deep links: `campusly-family://` + home, fees, diary, messages, bus, results, results/res_half, attendance, calendar, pickup/pk_today, notifications, child, chat/chat_isha, circular/cir_annual, homework/hw_eng_06, settings.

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
Built screens (2026-11-28): sign-in with demo accounts, OTP with Fill, "Who is using the app?" (parent or student on one mobile).
- Parent tabs: Home (early-pickup alert, child card, fees hero, quick actions, live bus card, Today cards, Coming up), Fees (pay sheet UPI/card/net banking, success, receipts), Diary (homework, teacher notes with reply), Messages (circulars, chat), More.
- Student tabs: Home (next exam, date sheet, notices), Exams (date sheet, results), Notices, Homework, More.
- Pushed screens: school bus on a real map (MapLibre + CARTO, road route, bus moving every few seconds), results and result detail (acknowledge, re-check), attendance calendar, school calendar, early pickup with gate code, notifications, child profile, receipt, payment success, homework detail, circular detail (consent and slot answers), chat thread (teacher replies after a few seconds), language and alerts (English or ગુજરાતી for tabs and greetings).
- Shared UI in `src/components`: toast, skeleton, bottom sheet, progress bar, quick action, route map, payment sheet, reply sheet and more. No placeholders are left.