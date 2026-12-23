# 01: Two clients share an object

**What to build:** One client announces an object, and another sees it, follows its changes and sees it disappear. Both use the framework SDK against a test hub, over a real WebSocket. This lays down the monorepo and the path through SDK, protocol, hub and Core DB that all later tickets extend.

**Blocked by:** None (can start immediately)

**Status:** ready-for-agent

**Design:** [spec](../spec.md), [protocol](../../../docs/protocol.md#messages), [Core DB](../../../docs/core-db.md#an-object), [SDK](../../../docs/framework-sdk.md), [folders and packages](../../../docs/architecture.md#proposed-folders)

- [ ] After one `bun install`, one command runs all tests and one checks all types. The tests of a single package can run alone
- [ ] The only dependencies are `typescript` 6 and `@types/bun` for the version of Bun in use
- [ ] A package can import only the packages it lists, through their public entry point. The SDK does not depend on the core
- [ ] A test starts a test hub, connects several clients by name and stops it again
- [ ] `get` and `subscribe` show an announced object with its ID, types, name, description, tags, owner, `online` and outputs. Every object has the output `error`, which is empty at first
- [ ] `subscribe` works for an object, an output, and only the value of an output
- [ ] A patch sends only what changed. `null` removes a property, and an array is replaced as a whole
- [ ] When the object is removed, the subscriber is told. The subscription stays, and the object is sent again if it returns
- [ ] Subscribing to an object that does not exist yet is not an error
- [ ] The server gives each value a timestamp unless the owner did. An older value does not replace a newer one, and a time in the future becomes the time of the server
- [ ] A client that changes the outputs of somebody else's object gets `not-allowed`, and an unknown ID gives `not-found`
- [ ] An operation that is not built yet gives `invalid`, with a text that says so
- [ ] Errors reach the author as an `F1Error` with the code from the protocol
- [ ] Several messages can be sent in one array, unknown fields are ignored, and a client without a common protocol version is refused with that reason
- [ ] The interface of the Core DB is asynchronous and exchanges only plain data
