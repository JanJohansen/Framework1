# 07: Approval

**What to build:** A new browser waits and shows a code until a user approves it. The administrator runs a command on the computer where F1 runs, and enters the code it prints in the browser. The browser is then approved for good, also after a restart. The page can now be opened from other devices in the home.

**Blocked by:** 06

**Design:** [who may connect](../../../docs/design/protocol.md#who-may-connect), [connecting](../../../docs/design/framework-sdk.md#connecting), [what is held and saved](../../../docs/design/core-db.md#what-is-held-and-saved)

- [x] A new client gets `waiting` and can do nothing else until it is approved. `connect` is finished when it is
- [x] The page shows the client's own code and a field for the administrator code while it waits
- [x] A command on the computer where F1 runs prints an administrator code. It works once, expires after 10 minutes and cannot be found by trying many codes
- [x] A browser that enters the code is approved and becomes an administrator
- [x] An approved name with the wrong secret is refused, and so is a second new client that asks for a name somebody already has
- [x] A plugin that F1 has started needs no approval
- [x] Each client is an object with the type `client@1`, owned by F1. It shows whether it is waiting, whether it is an administrator and how many connections it has
- [x] Persistent objects are saved with SQLite: clients, plugins and types. An approval is saved before the client is told
- [x] Only a hash of each secret is saved. Neither secrets nor administrator codes appear in an object or a log, except the code printed by the command
- [x] The saved data is in a folder that Git ignores
- [x] The test hub can be started without automatic approval, and with the saved data of an earlier one. A test shows that an approval survives a restart
- [x] The page works over plain HTTP from another device in the home, where browsers lack `crypto.subtle` and `crypto.randomUUID`
- [x] The server accepts connections from the home network, and a page from another website still cannot connect

## Comments

Built 2026-12-23. The tests are `approval` and `connecting` in `packages/test-hub/test`, and `server` in `apps/server/test`.

It was also tried in Edge with a made-up Home Assistant, over plain HTTP at the computer's address on the network, where the browser has neither `crypto.subtle` nor `crypto.randomUUID`: a wrong code was refused, the right one showed the lamps, and the browser was still approved after F1 had been stopped and started. It has not been tried from another device, since the firewall of the computer decides whether that works.

Settled while building, and recorded in the design documents:

- The command is `bun run administrator-code`. It writes the hash of the code directly into the saved data, so it works whether or not F1 is running, and only somebody with access to those files can use it.
- A code is worthless after 10 wrong attempts, counted for all clients together.
- A client that waits is not saved, and is forgotten when it disconnects.
- A new reason for `close`: `name-taken`.
- The Core DB has private data, which is not part of any object. The hashes are there.

To know in later tickets:

- **08:** a page that waits and loses its connection has to be reloaded, like any other page.
- **08:** `f1.connection` can be `waiting`, but does not exist yet. The hub sends `waiting` again if the client connects again.
- **09:** a plugin has the same secret as long as F1 runs, so it can be restarted with it.
- **Later:** saved types that nobody uses are not removed yet, and neither are the objects of plugins that are no longer installed. If a shared type such as `light@1` is changed in a way that clashes with the saved one, it is refused with `conflict`, also after a restart. Before, a restart was enough. During development, `data/` can be deleted, but every client must then be approved again.
