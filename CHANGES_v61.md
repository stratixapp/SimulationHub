# v61 - Dot Construction Workspace added to the hub

## Added
- `construction-simulator/` = the Dot Workspace (training build) from dot-workspace-training.zip. The hub card
  "Dot Construction Workspace" already pointed at this folder; it is no longer Coming Soon (`SOON` in index.html now lists only gcc, internship).
- Data stays in the browser (IndexedDB `dotws`, sign-in key `dotws_s`), separate from every other simulator.

## Changed for the hub
- `construction-simulator/sw.js`: cache `dotws-v32`; the activate step now deletes only caches that start with `dotws-`
  (it used to delete every other cache, which would have wiped the other simulators' offline copies - see README, Service workers).
- `construction-simulator/index.html`: loads `../shared/hub-activity.js`, so opening it appears in the Admin console Activity list.
- `shared/hub-activity.js`: new app id `construction`.
- `admin/hub-admin.js`: new app entry "Dot Construction Workspace"; localStorage keys starting `dotws` are counted under it.
- `sw.js` (hub): cache `dot-ecosystem-hub-v24`.

## Checked
- Hub card opens the licence box and then `construction-simulator/index.html`; first run shows "Create your company", setup works, sidebar loads.
- `node tests/run-all.js` -> ALL GREEN, 102 checks. Other simulators' caches survive opening the Workspace.

## Not changed / good to know
- Users and passwords of the Workspace live in IndexedDB, so the Admin console (which reads localStorage) cannot list them or clear them;
  use Workspace > Settings (Backup & restore / Erase) for that.
- `index-classic.html` (old hub page) was not given an extra card.

## v61 (second part) - Back to Hub button, ICEGATE rename
- **Back to Hub**: new `shared/back-to-hub.js`, one small pill that goes to the hub. It shows only on each simulator's opening screen
  (it hides by itself once the student is signed in / past the opening page): Logistics intro + sign-in, ICEGATE home + login (both copies),
  Emirates Tax Portal home, GST name gate, OATS / HR / Procurement sign-in, ERP set-up / sign-in, Dot Workspace landing / sign-in / set-up,
  Cadence (opens straight into the app, so the button stays there).
- Service-worker caches bumped so returning students get the new pages: skelora-v110, vatsim-cache-v23, gst-simulator-pwa-v14-github,
  oats-cache-v31, skelora-hr-v6, dot-erp 2026-12-02.1, dotws-v33.
- **Hub card renamed**: "Export Import Workflow" -> "ICEGATE Training Portal" (and "... (Cadence Edition)"), in index.html and index-classic.html.
- **Standalone ICEGATE with the Logistics login** (already built in v60) re-tested in a real browser for tcos/ and supplychain-tcos/:
  Logistics Student ID + password signs in, a wrong password is refused. Works only in the same browser where the Logistics account was created.

## v61 (third part) - Admin console link restored in the hub Settings
- The new hub page (v60 design) had lost the "Admin console -> Open" row that the classic page has, so `settings.html` (users, logins, activity,
  storage and memory) could not be reached from the hub. The Settings window in `index.html` now has it again (Open -> `settings.html`, still locked with the DOT access code).
