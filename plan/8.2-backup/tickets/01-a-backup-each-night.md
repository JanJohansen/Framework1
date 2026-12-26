# 01: A backup each night

**What to build:** F1 copies what it has saved each night, and Admin shows the backups that there are.

**Blocked by:** None

- [x] A backup is made at 03:00, and soon after the start when F1 did not run then
- [x] It has what was changed just before it was made, and nobody waits while it is made
- [x] The last 14 are kept, and the number can be changed in Admin
- [x] History is copied too when an administrator has said how many to keep
- [x] `F1_BACKUP_FOLDER` chooses another folder. Files that F1 did not make are never touched
- [x] Admin shows the backups, the folder, that `.env` is not in them, and why one could not be made
