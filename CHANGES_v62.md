# v62 - Dot Construction Workspace updated (separate workspaces, fixes)

## Changed
- `construction-simulator/` = the latest Dot Workspace training build (dot-workspace-training v32) with the same hub edits as v61 kept:
  `index.html` still loads `../shared/hub-activity.js` and the Back to Hub pill; `sw.js` still deletes only caches that start with `dotws-`
  (the plain build deletes every other cache, which would wipe the other simulators' offline copies - do not upload the plain build into the hub).
- Cache `dotws-v34`, so returning students get the new files.

## New in the Workspace
- **Separate workspaces**: "Create an account" on the sign-in page now creates a new, separate workspace; that person is its System Administrator and sees none of the first
  administrator's data. Users, projects, audit log and Training Center data are separate per workspace. The first "Create your company" account keeps
  Backup & restore, Account registration and "Erase all data" (wipes every workspace in that browser). A practice account sees "Erase my workspace".
- Project codes only need to be unique inside a workspace. The browser database was upgraded to version 10; existing data is kept.
- Settings > **Erase all data** / **Erase my workspace** (type ERASE + password + last confirm).

## Fixed
- Project Communication: a Draft delay notice no longer counts as "days claimed" until it is issued.
- Delay notices / EOT records refuse an "Event / delay start date" in the future.

## Checked
- `node tests/run-all.js` -> ALL GREEN, 102 checks.
- Workbook Chapters 1 to 22 run step by step in a simulated browser (jsdom, not a real browser); every Expected result matched. All 37 pages clicked as 8 roles: no JavaScript errors.
- Opened from the hub folder: Back to Hub pill shows, hub activity log works, create company / create account / separate workspace works.

## Good to know
- Students' saved data (IndexedDB `dotws`) stays in their browser when the folder on GitHub is replaced.
- Uploading to GitHub: the web page does not unzip. Unzip first, then upload the folder `construction-simulator` (exact name) with all its files.
