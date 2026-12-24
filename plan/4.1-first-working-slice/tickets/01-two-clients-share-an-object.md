# 01: Two clients share an object

**What to build:** One client announces an object, and another sees it, follows its changes and sees it disappear. Both use the framework SDK against a test hub, over a real WebSocket. This lays down the monorepo and the path through SDK, protocol, hub and Core DB that all later tickets extend.

**Blocked by:** None (can start immediately)

**Design:** [spec](../spec.md), [protocol](../../../docs/design/protocol.md#messages), [Core DB](../../../docs/design/core-db.md#an-object), [SDK](../../../docs/design/framework-sdk.md), [folders and packages](../../../docs/architecture.md#proposed-folders)

- [x] After one `bun install`, one command runs all tests and one checks all types. The tests of a single package can run alone
- [x] The only dependencies are `typescript` 6 and `@types/bun` for the version of Bun in use
- [x] A package can import only the packages it lists, through their public entry point. The SDK does not depend on the core
- [x] A test starts a test hub, connects several clients by name and stops it again
- [x] `get` and `subscribe` show an announced object with its ID, types, name, description, tags, owner, `online` and outputs. Every object has the output `error`, which is empty at first
- [x] `subscribe` works for an object, an output, and only the value of an output
- [x] A patch sends only what changed. `null` removes a property, and an array is replaced as a whole
- [x] When the object is removed, the subscriber is told. The subscription stays, and the object is sent again if it returns
- [x] Subscribing to an object that does not exist yet is not an error
- [x] The server gives each value a timestamp unless the owner did. An older value does not replace a newer one, and a time in the future becomes the time of the server
- [x] A client that changes the outputs of somebody else's object gets `not-allowed`, and an unknown ID gives `not-found`
- [x] An operation that is not built yet gives `invalid`, with a text that says so
- [x] Errors reach the author as an `F1Error` with the code from the protocol
- [x] Several messages can be sent in one array, unknown fields are ignored, and a client without a common protocol version is refused with that reason
- [x] The interface of the Core DB is asynchronous and exchanges only plain data

## Comments

Built and reviewed 2026-12-23. The tests are in `packages/test-hub/test`.

Settled while building, and recorded in the design documents:

- `f1.onError` tells about errors that nobody waits for, and `f1.close()` ends the connection.
- `close` has the reasons `no-common-version` and `invalid-hello`, besides `replaced`.
- When a value is removed, its `ts` stays and says when that was.

To know in later tickets:

- An object still shows `online: true` after its owner has disconnected, until ticket 08.
- The empty `error` that F1 adds has the timestamp of the server. If an owner sends an `error` with a timestamp of its own from a clock that is slightly behind, it can count as older and be ignored. An owner avoids this by leaving out `ts`.
