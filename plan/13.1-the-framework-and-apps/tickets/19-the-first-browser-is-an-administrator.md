# 19: The first browser becomes an administrator

**What to build:** on a new installation, the first browser is approved as an administrator without a code. Decided by the owner, 2027-01-01.

**Blocked by:** None

- [x] The first browser that connects is approved as an administrator, when no client is an administrator
- [x] An administrator that is offline or disabled counts, so this never happens again on an installation that is in use
- [x] Only one browser is approved when several connect at the same time. A device or another program is never approved in this way
- [x] F1 writes in the log which browser was approved, and from which address
- [x] `bun run administrator-code` still works, and F1 writes the command in the log at each start
