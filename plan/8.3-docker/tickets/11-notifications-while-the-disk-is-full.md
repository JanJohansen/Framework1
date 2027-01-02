# 11: Notifications while the disk is full

**What to build:** every notification is shown while the disk is full, also those from flows and plugins, such as about a water leak.

**Blocked by:** None

**Decided by the owner, 2027-01-02:** it holds for all notifications, and not only for the one about the disk. They are kept in memory, saved when there is space, and lost only if F1 is stopped before that.

- [ ] A notification from a flow or a plugin is shown while the disk is full
- [ ] It can be closed while the disk is full
- [ ] It is saved when there is space, also in the notification log
- [ ] The memory that they use has a limit
- [ ] The design of the Core DB and of notifications say so
