# Campusly phone apps

Two **React Native CLI** apps (no Expo, decided 2026-11-26). The six phone apps in the requirements are combined into these two (decided 2026-11-23, see `../web/PROJECT_STATE.md`).

| App | Folder | Who | Demo sign-in (code `123456`) |
|---|---|---|---|
| Campusly Family | `family-app/` | Parents and students | Nirav Sharma `9825070001` |
| Campusly Staff | `staff-app/` | Every school role (Principal = Management app) | Kiran Desai `9825030001`, Isha Menon `9825050001`, Hiral Modi `9825040005`, Suresh Rana `9825060002` |

Code structure rules: [CODE_STRUCTURE.md](CODE_STRUCTURE.md). Each app's own notes: `<app>/AGENTS.md`.

## Needs
- Node 20.19.4 or newer (your current Node 20 works; React Native 0.86.3 is pinned for that reason).
- iOS: Xcode and CocoaPods. Android: Android Studio with an SDK and JDK 17.

## Run
```bash
cd family-app        # or staff-app
npm install
npm run pods         # iOS, first time and after native packages change
npm start            # terminal 1: Metro
npm run ios          # terminal 2: build + open on the simulator (or: npm run android)
```
The first iOS build takes several minutes; later runs only reload JavaScript.

Both apps use static demo data from `src/mock` (same cast as the web app). The code is duplicated between the two apps for now; moving common parts (theme, components, mock, API types) to `../shared` is a later step.
