# 03: Approving from another client

**What to build:** An administrator lets in a new client from another client, and decides who else is an administrator. No command is needed any more, except for the first one.

**Blocked by:** 02

**Status:** done

**Design:** [who may connect](../../../docs/protocol.md#who-may-connect), [the spec](../spec.md#clients)

- [x] F1 answers calls on its own objects, by the same rules as other owners
- [x] `approve` lets in a waiting client at once on all its connections, and makes it an administrator if asked to
- [x] `setAdministrator` makes an approved client an administrator, and takes it away again
- [x] The last administrator cannot be demoted, whether or not it is connected
- [x] Only an administrator may make these calls. Everyone else gets `not-allowed`, and what cannot be done now gives `conflict` with a text for a person
- [x] The client object of an installed plugin refuses the calls
- [x] Everything is saved before the caller gets the answer. A test shows that it survives a restart
- [x] The administrator code works as before

## Comments

Built 2026-12-23. The tests are `administrators` in `packages/test-hub/test`.

Settled while building:

- `conflict` is also the answer for the client object of an installed plugin, with a text that says why.
- Whoever is not an administrator gets `not-allowed` before anything else is checked, so they do not learn whether it would have been possible.
- Checking values has moved from the SDK to the protocol package, so that F1 checks the arguments of its own calls by exactly the same rules.
- When F1 starts, it gives the clients that were saved by an older version the calls that they lack.

To know in later tickets:

- **04 and 10:** a call on an object of F1 is added in `clients.ts`, in the list `calls`. Another kind of object, such as `plugin@1`, needs a list of its own, which the hub is given.
- **10:** these calls are carried out in order among the messages. One that waits for `hub.patch` would wait for itself.
