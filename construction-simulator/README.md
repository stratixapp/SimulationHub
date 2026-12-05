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
