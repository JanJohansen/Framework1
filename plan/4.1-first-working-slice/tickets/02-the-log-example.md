# 02: The log example

**What to build:** The test that step 4 is about. Two panels in one browser and one in another show the log of a script. The owner has exactly one subscription, and none after all panels have closed. A panel is a scope.

**Blocked by:** 01

**Design:** [spec](../spec.md#testing-decisions), [subscriptions](../../../docs/design/protocol.md#subscriptions), [scopes](../../../docs/design/framework-sdk.md#sharing-subscriptions), [events and on-demand values](../../../docs/design/framework-sdk.md#events-and-on-demand-values), [ADR 0001](../../../docs/decisions/0001-values-are-sent-unless-on-demand.md), [ADR 0006](../../../docs/decisions/0006-scopes-end-subscriptions.md)

- [x] The log example passes, step by step as in the table in the spec. Each panel gets each event exactly once, and the owner is told to start once and to stop once
- [x] The test hub tells how many clients subscribe to an address, and whether the owner has been asked
- [x] An event that nobody subscribes to does not leave the owner's process
- [x] An on-demand state is sent only while somebody subscribes. A new subscriber gets the latest value the owner has given
- [x] A subscription to a whole object includes neither its events nor its on-demand values
- [x] `whileNeeded` runs when the first subscriber comes, and what it returned runs when the last has gone
- [x] Closing a scope cancels its subscriptions, removes its listeners and closes the scopes inside it
- [x] A second scope that asks for the same data gets the latest value at once, without a message to the hub
- [x] When one scope is replaced by another with the same subscriptions in the same piece of running code, nothing is sent
- [x] When the last scope that needs the data closes, the owner is told at once and not after a waiting time

## Comments

Built 2026-12-23. The tests are `log-example`, `events`, `on-demand` and `scopes` in `packages/test-hub/test`.

Settled while building, and recorded in the design documents:

- The reply to a subscription waits until the owner has answered, so that `ready` means that an on-demand value is there and that events will arrive.
- `get` does not ask the owner for an on-demand value.
- A closed scope refuses to start anything new. Announced objects are not removed with their scope.
- All messages from the SDK wait until the running code has finished, not only subscriptions. They would otherwise change places.

To know in later tickets:

- **03:** the hub does not know which outputs are events, so it asks the owner for any output that the object does not have. With definitions it can ask only for events, and a misspelled output can be noticed.
- **08:** if an owner never answers, the client's `ready` waits until the hub has disconnected the owner. When an owner announces its object again on a new connection, it is already asked again.
- **08:** the SDK only remembers the values of on-demand states. If a state becomes on demand after it was announced, a subscriber gets no value until the next one is given. Remembering all values, which announcing again needs, solves this too.
