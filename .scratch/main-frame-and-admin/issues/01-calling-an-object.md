# 01: Calling an object

**What to build:** A client asks an object of another client to do something, and gets the result, or an error that says whether anything can have happened. Two programs that use the framework SDK on one test hub show it.

**Blocked by:** None (can start immediately)

**Status:** ready-for-agent

**Design:** [calls in the protocol](../../../docs/protocol.md#inputs-calls-and-errors-on-objects), [owning objects](../../../docs/framework-sdk.md#owning-objects), [the spec](../spec.md#calls)

- [ ] Any approved client can call an object with named arguments, and gets what the function in `onCall` returns, also when it returns a promise
- [ ] The owner is told which client called. The hub fills in the name, so it cannot be faked
- [ ] An object has the calls that it has a function for, and shows them in `calls`
- [ ] An unknown object, an owner that is not connected and a call that the object does not have give `not-found`, `offline` and `not-found`, in that order
- [ ] A function that throws gives `failed` with its text
- [ ] An owner that disappears during a call gives `result-unknown`. The call is not repeated when it returns
- [ ] `f1Timeout` makes the SDK of the caller give up with `timeout`. The owner gets it with the other arguments, and a reply that comes later is ignored
- [ ] Calls to one object do not wait for each other, and none is skipped. Messages from others are not delayed while the hub waits for a result
- [ ] `call` works from a scope and in a Vue component, also after the scope is closed
