# 07: Approval

**What to build:** A new browser waits and shows a code until a user approves it. The administrator runs a command on the computer where F1 runs, and enters the code it prints in the browser. The browser is then approved for good, also after a restart. The page can now be opened from other devices in the home.

**Blocked by:** 06

**Status:** ready-for-agent

**Design:** [who may connect](../../../docs/protocol.md#who-may-connect), [connecting](../../../docs/framework-sdk.md#connecting), [what is held and saved](../../../docs/core-db.md#what-is-held-and-saved)

- [ ] A new client gets `waiting` and can do nothing else until it is approved. `connect` is finished when it is
- [ ] The page shows the client's own code and a field for the administrator code while it waits
- [ ] A command on the computer where F1 runs prints an administrator code. It works once, expires after 10 minutes and cannot be found by trying many codes
- [ ] A browser that enters the code is approved and becomes an administrator
- [ ] An approved name with the wrong secret is refused, and so is a second new client that asks for a name somebody already has
- [ ] A plugin that F1 has started needs no approval
- [ ] Each client is an object with the type `client@1`, owned by F1. It shows whether it is waiting, whether it is an administrator and how many connections it has
- [ ] Persistent objects are saved with SQLite: clients, plugins and types. An approval is saved before the client is told
- [ ] Only a hash of each secret is saved. Neither secrets nor administrator codes appear in an object or a log, except the code printed by the command
- [ ] The saved data is in a folder that Git ignores
- [ ] The test hub can be started without automatic approval, and with the saved data of an earlier one. A test shows that an approval survives a restart
- [ ] The page works over plain HTTP from another device in the home, where browsers lack `crypto.subtle` and `crypto.randomUUID`
- [ ] The server accepts connections from the home network, and a page from another website still cannot connect
