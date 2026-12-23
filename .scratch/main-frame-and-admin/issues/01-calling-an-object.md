# 01: Calling an object

**What to build:** A client asks an object of another client to do something, and gets the result, or an error that says whether anything can have happened. Two programs that use the framework SDK on one test hub show it.

**Blocked by:** None (can start immediately)

**Status:** done

**Design:** [calls in the protocol](../../../docs/protocol.md#inputs-calls-and-errors-on-objects), [owning objects](../../../docs/framework-sdk.md#owning-objects), [the spec](../spec.md#calls)

- [x] Any approved client can call an object with named arguments, and gets what the function in `onCall` returns, also when it returns a promise
- [x] The owner is told which client called. The hub fills in the name, so it cannot be faked
- [x] An object has the calls that it has a function for, and shows them in `calls`
- [x] An unknown object, an owner that is not connected and a call that the object does not have give `not-found`, `offline` and `not-found`, in that order
- [x] A function that throws gives `failed` with its text
- [x] An owner that disappears during a call gives `result-unknown`. The call is not repeated when it returns
- [x] `f1Timeout` makes the SDK of the caller give up with `timeout`. The owner gets it with the other arguments, and a reply that comes later is ignored
- [x] Calls to one object do not wait for each other, and none is skipped. Messages from others are not delayed while the hub waits for a result
- [x] `call` works from a scope and in a Vue component, also after the scope is closed

## Comments

Built 2026-12-23. The tests are `calls` in `packages/test-hub/test`.

Settled while building, and recorded in the design documents:

- A caller that loses its own connection during a call gets `result-unknown` and not `offline`, because `offline` means that nothing has happened.
- An owner can remove a call that cannot be made right now, and return it, in the same way as an input.
- Whatever the function throws is `failed` for the caller, also an `F1Error`.
- A call without a result gives `null`.

To know in later tickets:

- **02:** the arguments are not checked yet, and the editor knows neither them nor the result.
- **03:** a call on an object of F1 itself always gives `not-found`.
- The function is not told who calls. The message has the name in `from`, but the SDK does not pass it on, as with inputs. It can be added when something needs it.
