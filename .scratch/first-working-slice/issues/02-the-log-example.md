# 02: The log example

**What to build:** The test that step 4 is about. Two panels in one browser and one in another show the log of a script. The owner has exactly one subscription, and none after all panels have closed. A panel is a scope.

**Blocked by:** 01

**Status:** ready-for-agent

**Design:** [spec](../spec.md#testing-decisions), [subscriptions](../../../docs/protocol.md#subscriptions), [scopes](../../../docs/framework-sdk.md#sharing-subscriptions), [events and on-demand values](../../../docs/framework-sdk.md#events-and-on-demand-values), [ADR 0001](../../../docs/adr/0001-values-are-sent-unless-on-demand.md), [ADR 0006](../../../docs/adr/0006-scopes-end-subscriptions.md)

- [ ] The log example passes, step by step as in the table in the spec. Each panel gets each event exactly once, and the owner is told to start once and to stop once
- [ ] The test hub tells how many clients subscribe to an address, and whether the owner has been asked
- [ ] An event that nobody subscribes to does not leave the owner's process
- [ ] An on-demand state is sent only while somebody subscribes. A new subscriber gets the latest value the owner has given
- [ ] A subscription to a whole object includes neither its events nor its on-demand values
- [ ] `whileNeeded` runs when the first subscriber comes, and what it returned runs when the last has gone
- [ ] Closing a scope cancels its subscriptions, removes its listeners and closes the scopes inside it
- [ ] A second scope that asks for the same data gets the latest value at once, without a message to the hub
- [ ] When one scope is replaced by another with the same subscriptions in the same piece of running code, nothing is sent
- [ ] When the last scope that needs the data closes, the owner is told at once and not after a waiting time
