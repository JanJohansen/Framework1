# 04: Disabling and withdrawing a client

**What to build:** An administrator shuts out a client for a while, lets it back in without anything being done on the device, or forgets it for good. The [complete example](../spec.md#testing-decisions) in the spec works from beginning to end.

**Blocked by:** 03, 05

**Status:** ready-for-agent

**Design:** [disabling and withdrawing](../../../docs/protocol.md#disabling-and-withdrawing-a-client), [the spec](../spec.md#clients)

- [ ] `setDisabled` ends all connections of the client. It connects again by itself, waits, and is told that it is disabled
- [ ] When it is enabled, it gets `welcome` on the same connection, and its objects are online again
- [ ] It stays disabled after a restart. It is not shown as waiting for approval
- [ ] The last administrator that is not disabled cannot be disabled or demoted, and a disabled administrator may not make any of the calls
- [ ] `withdraw` works only for a disabled client. Its secret is forgotten, its objects are removed at once, and it waits with its code as a new client
- [ ] The administrator code also enables a disabled client
- [ ] `onWaiting` is told as a third argument that the client is disabled. Programs that do not use it still work
- [ ] The waiting screen says that the browser is disabled, and shows the field for an administrator code only after a click
- [ ] The complete example of the spec is a test
