# DOT WORKSPACE (Phase 1)
Static PWA. Deploy: push this folder to a GitHub repo, Settings > Pages > Deploy from branch (root). Open the URL; first visit shows administrator setup.
Data lives in this browser's IndexedDB (per device). Permissions and sign-in are access gating in the browser, not server-side security. Back up by exporting (Phase 4+) and do not clear site data.

## Training Center (simulator mode)
Menu: TRAINING. Students load the sample project TRN01, complete 20 auto-checked tasks, write 10 emails (rubric marked), and do Excel practice in real Excel using a personal workbook, entering answers in the app.
Teacher page (optional PIN): pass mark, weights, attempts, model answers, class key, batch; class report from students' progress files; Excel answer key by student email; resets (scores, training project, all project records, factory).
Files: js/training.js, js/train_email.js, js/train_excel.js. Data stays in each student's browser.


## Erase all data (v30)
Settings > Erase all data (System Administrator only). Deletes every record on this device, including users, projects, documents, repository files, audit log and Training Center data, then returns to "Create your company". Requires typing ERASE and the admin password, plus a final confirmation. Use "Download a backup first" on the same tab if you may need the data again.


## Separate workspaces for students (v31)
When "Account registration" is set to give each person their own workspace (the default), someone who creates an account gets a new, separate workspace and becomes its System Administrator. They can add users, create projects and run every workbook task without affecting anyone else. Each workspace has its own company profile, users, projects, audit log and training data; other workspaces' data is never listed. The main administrator (the first "Create your company" account) keeps Backup & restore, Account registration and "Erase all data" (which wipes every workspace on the device). A student administrator sees "Erase my workspace", which deletes only their own workspace.
Project codes only need to be unique inside a workspace. The database was upgraded to version 10 for this; existing data is kept. Accounts created earlier as Project Managers stay in the main workspace.
Limits: this separation is enforced in the interface, as in the rest of the app, not by a server. Data still lives only in the browser on each device.

## v32 fixes
- Project Communication: a Draft delay notice no longer counts as "days claimed" until it is issued.
- Delay notices and EOT records now refuse an "Event / delay start date" in the future.

## v33 fixes
- Editing an inspection, NCR, test, snag or HSE record with an empty location now shows "Location is required." (was "kind is not defined").
- Transmittal actions: an error is no longer hidden by an "Updated" message; a closed incoming item can no longer be re-opened by a late acknowledgement.
- Dates ("today", overdue, productivity, on-time submission) now follow the project time zone instead of the device time zone.
- Edits now apply the same rules as create: delay notice / EOT event date and days claimed, approved ITP for inspections, due date for meeting actions.
- Distribution blocks "For Construction" for a revision approved with comments (same rule as transmittals).
- Handover: a disposed file no longer counts as evidence and is not offered as a source.
- Pending-submissions reminder email no longer links documents more than once.
- Repository: "Upload as a new version of" lists only active files in folders you can view.
- Editing a project keeps inactive team members.
- Removed extra document types show their code instead of "undefined".
- Restore runs in one transaction; files of projects not in the backup are removed.
- Training project TRN01 is per user, so users in a shared workspace no longer overwrite each other.
- Formula engine: MAX/MIN of an empty range give 0, ROUND rounds halves away from zero like Excel, TEXT supports mmm/mmmm.
- Daily report totals are rounded to 2 decimals; stale status filters reset; grid paste ignores a stale selection; service worker caches only successful same-origin responses.
