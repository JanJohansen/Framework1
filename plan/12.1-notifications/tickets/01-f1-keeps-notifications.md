# 01: F1 keeps notifications

**What to build:** a client can show, end and close a notification, and F1 itself tells about new versions, backups and plugins.

**Blocked by:** None

- [x] Each notification that is current is an object, and is there again after a restart
- [x] The same key changes a notification and makes no new one
- [x] One whose cause is gone ends by itself, but an alarm stays until it is acknowledged
- [x] What is closed while its cause remains does not come back until the cause has been gone, unless it has become more serious
- [x] Only administrators can close what is for administrators
- [x] Earlier ones are kept for 90 days, with who closed them and when
- [x] A client can only use its own sources, and an administrator can disable a source and choose its level and who gets it
- [x] Administrators are told about a new version, a backup that failed, and a plugin that has stopped and is not back at once
