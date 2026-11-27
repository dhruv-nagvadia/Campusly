# D8. Biometric devices, user mapping and punch import

Flow folder: `13-attendance-leave-proxy` | Brief: `0-requirements-staff-leave-proxy.md` (sections 3i, 4D R36 and R39, 11 screen 15) | Part: **13d** | Surface: responsive web (cards, tables that scroll inside their box, drawers).

Role: HR Executive and Administrative Officer add devices, map users and import files. Principal, Vice Principal and Trustee read only. Other roles do not see the page (403: "You do not have access to staff attendance.").

Route: `/schools/:schoolId/staff-attendance/devices` (third tab: Devices and import).

## Purpose
Bring the punches of the school's fingerprint or face device into Campusly from the CSV file the device exports, say which device user is which staff member, and never lose a punch that has no owner yet.

## Sections (`GET /staff-attendance/devices`)
1. **Devices**: card per device with name, brand and model, serial number, location, status badge (**Active** or **Off**), last import ("Last import 17 Oct 2026 08:15" or "No file imported yet"), people mapped. Buttons **Add device** (section header) and **Edit** on each card. Empty: "No device added yet. Add your device to import its punches."
2. **User mapping**: table Device, Device user ID, Person (name and staff code), **Remove**. Button **Map a user**. A search box appears when there are more than 8 rows. Empty: "No device user is mapped yet."
3. **Unmapped punches**: table Device, Device user ID, Punches, First, Last, **Map to a person**. Text: "These punches came from a device user ID that is not mapped. They are kept, never lost. Map the ID and they belong to that person at once." Empty: "No unmapped punches."
4. **Import punches** (panel, below).
5. **Import history**: the last 10 files: Device, File, Imported (date and time), Rows, Saved, Unmapped, Duplicates, By. Empty: "No file imported yet."

## Device drawer (Add device, Edit device)
| Field | Rule and exact message |
|---|---|
| Device name | 3 to 40 characters. "Use 3 to 40 characters." |
| Brand | eSSL, ZKTeco, Mantra, Other (from the server). "Required" |
| Model | optional, up to 40 characters |
| Serial number | required, 3 to 40 characters, unique in the school. "Use at least 3 characters" / "A device with this serial number already exists." (server) |
| Location | optional, up to 80 characters ("Main gate") |
| Status (Edit only) | Active or Off. Helper: "An Off device cannot import files." |
Buttons **Cancel**, **Save device**. A new device starts Active. Toasts: "Device added", "Device saved". Server `fields` go under the boxes.

## Map a user (drawer)
| Field | Rule and exact message |
|---|---|
| Device | the school's devices |
| Device user ID | 1 to 20 characters. "Required" / "Use 20 characters or fewer" / "This device user ID is already mapped." (server) |
| Person | search box then a list of staff (name and code); a person who already has an ID on the chosen device is shown but not selectable ("already has an ID on this device"). "Required" |
Opened from an unmapped row, Device and Device user ID are filled and **disabled** with the line "Fixed: these punches came from this ID." and the drawer says "The N punches from this ID then belong to this person and their days are recalculated." Button **Save mapping**. Toast: "Mapped. Their days are recalculated." **Remove** opens a confirm: "Remove ID 14 on Main gate from Anil Kumar? Punches already saved stay with Anil Kumar. New punches with this ID go to Unmapped punches." Buttons **Keep mapping**, **Remove mapping**.

## Import panel (Check, then Import)
1. **Device**: list of devices; an Off device is shown but disabled, with "This device is switched off. Switch it on in Edit to import." Nothing to import when no device is Active.
2. **CSV file**: `.csv` only. The panel shows the format: `Device user ID, Date time dd/mm/yyyy HH:mm:ss, Direction (optional)` and a button **Download sample file** (made in the browser). The file is read in the browser; nothing is saved when it is chosen. Messages: "Choose a CSV file (.csv). In Excel use File, Save as, CSV." / "The file is bigger than 2 MB." / "A file can have up to 5,000 rows. Split it and import again." (shown under the file box).
3. **Check file** (dry run `POST .../import/check`, saves nothing). Result:
   - Tiles: **Rows in the file**, **OK**, **Unmapped**, **Duplicate**, **In a closed month** (not saved).
   - **Problems** with line numbers ("Line 14: Date time must look like 14/10/2026 09:31:05.") up to 50; these lines are skipped.
   - **Warnings** ("More than 10 percent of the punches fall far outside the shift times. Check the clock of the device.").
   - **First 20 rows**: Line, Device user ID, Person, Date, Time, Direction, State chip (OK, Unmapped, Duplicate).
4. **Import N punches** where N is OK plus Unmapped (the rows that will be saved). Disabled with the reason "Nothing in this file can be saved." when N is 0. It opens a confirm: "Import N punches from {file} into {device}? {OK} go to staff days. {Unmapped} are kept under Unmapped punches until you map them. {Duplicate} duplicates, {closed} rows in closed months and {problems} problem lines are skipped. Punches are never edited or deleted after this." Buttons **Not now**, **Import N punches**.
5. **Success**: "Imported 40 punches, 3 not mapped to anyone yet." plus "N staff days were recalculated." and a link **Open Today**. The file box clears. The server message is shown as is.
6. Errors: device off (409) and a failed check or import show as a danger alert with **Check again**; a changed device or file clears an old check.

## Rules
- Punches are never edited or deleted (R36). A saved punch is a duplicate when device, user ID, date and time (to the second) match. Statuses and late-rule deductions are recalculated for affected days (R39).
- A date in a closed month, before attendance started, or in the future is not saved.
- A device that sends no file is not detected ("Device offline" waits for the real backend).

## States to build
Loading skeleton, error with **Try again**, no access, empty in each section, drawers: validation, submitting, server error; import: no file, reading, checking, check done, problems, nothing to import, confirming, importing, success, failure. 375 / 768 / 1440 / 1920, Dark.

## Locked fields and role differences
Add device, Edit, Map a user, Map to a person, Remove, device and file choice, Check file and Import are disabled unless `can.settings`, with the visible line under the page header: "Only the HR Executive and the Administrative Officer can change devices, mapping and imports." Trustee and leaders read only.

## Responsive
- 375: one column; device cards full width; tables scroll sideways inside their own box; sample rows scroll the same way; drawers and dialogs fill the screen; buttons stack full width; tap targets 44 px.
- 768: device cards two across; tiles three across.
- 1440 and 1920: device cards three across inside the content width; tiles five across.
- No horizontal page scroll; long names wrap.

## Accessibility
Labels and helper or error text on every box; file box announces the chosen file; tables have captions and header cells; state chips carry text; the confirm dialogs trap focus and close with Esc; the Import button names how many punches.

## What it creates for later screens
Device and mapping rows used by every later import; biometric punches (source Biometric) that feed Today, My attendance, Months and the payroll export; Unmapped punches that stay until mapped; the import history; audit events (device added, mapped, unmapped, punches imported).
