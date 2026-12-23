# 04: Disabling and withdrawing a client

**What to build:** An administrator shuts out a client for a while, lets it back in without anything being done on the device, or forgets it for good. The [complete example](../spec.md#testing-decisions) in the spec works from beginning to end.

**Blocked by:** 03, 05

**Status:** done

**Design:** [disabling and withdrawing](../../../docs/protocol.md#disabling-and-withdrawing-a-client), [the spec](../spec.md#clients)

- [x] `setDisabled` ends all connections of the client. It connects again by itself, waits, and is told that it is disabled
- [x] When it is enabled, it gets `welcome` on the same connection, and its objects are online again
- [x] It stays disabled after a restart. It is not shown as waiting for approval
- [x] The last administrator that is not disabled cannot be disabled or demoted, and a disabled administrator may not make any of the calls
- [x] `withdraw` works only for a disabled client. Its secret is forgotten, its objects are removed at once, and it waits with its code as a new client
- [x] The administrator code also enables a disabled client
- [x] `onWaiting` is told as a third argument that the client is disabled. Programs that do not use it still work
- [x] The waiting screen says that the browser is disabled, and shows the field for an administrator code only after a click
- [x] The complete example of the spec is a test

## Comments

Built 2026-12-23. The tests are `disabling` in `packages/test-hub/test`, which has the complete example of the spec, and `approval` in the browser test.

Settled while building, and recorded in the design documents:

- **Withdrawing does not end the connections**, unlike what the spec says. The client is disabled, so they are waiting already, and the hub sends `waiting` again on them. For the user it looks the same. If they were ended, a page that had been reloaded while it was disabled would say that it could not connect.
- An administrator that disables itself gets the answer before its connection is ended.
- Asking for what is so already is accepted, and changes nothing.
- A program without `onWaiting` writes to the console that it is disabled.

To know in later tickets:

- **10:** a call on an object of F1 can return what is to be done when the caller has got the answer.
- **16:** a disabled client can still have connections, which only wait.
