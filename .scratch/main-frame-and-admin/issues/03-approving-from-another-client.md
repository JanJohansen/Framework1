# 03: Approving from another client

**What to build:** An administrator lets in a new client from another client, and decides who else is an administrator. No command is needed any more, except for the first one.

**Blocked by:** 02

**Status:** ready-for-agent

**Design:** [who may connect](../../../docs/protocol.md#who-may-connect), [the spec](../spec.md#clients)

- [ ] F1 answers calls on its own objects, by the same rules as other owners
- [ ] `approve` lets in a waiting client at once on all its connections, and makes it an administrator if asked to
- [ ] `setAdministrator` makes an approved client an administrator, and takes it away again
- [ ] The last administrator cannot be demoted, whether or not it is connected
- [ ] Only an administrator may make these calls. Everyone else gets `not-allowed`, and what cannot be done now gives `conflict` with a text for a person
- [ ] The client object of an installed plugin refuses the calls
- [ ] Everything is saved before the caller gets the answer. A test shows that it survives a restart
- [ ] The administrator code works as before
