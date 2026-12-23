# 01: Setting an input

**What to build:** A client sets an input on the object of another client. The owner gets the value in a function that belongs to the input, and everybody who follows the object sees what was asked for. Two programs that use the framework SDK on one test hub show it.

**Blocked by:** None (can start immediately)

**Status:** ready-for-agent

**Design:** [inputs in the protocol](../../../docs/protocol.md#inputs-calls-and-errors-on-objects), [owning objects](../../../docs/framework-sdk.md#owning-objects), [the spec](../spec.md#inputs-in-the-hub-and-the-core-db)

- [ ] Any approved client can set an input with `patch`. The request is stored, sent to those who subscribe to the object, and passed on to the owner with the name of the client that asked
- [ ] An object shows which inputs it has right now. It has those that the owner has given a function for in `onInput`
- [ ] An unknown object, an owner that is not connected and an input that the object does not have give `not-found`, `offline` and `not-found`, in that order. A patch with several inputs is accepted or refused as a whole
- [ ] The same value is passed on each time somebody asks for it
- [ ] F1 sets the timestamp of a request, and `null` as a value gives `invalid`
- [ ] The owner can correct, remove and return an input, and is not asked to carry out what it has written itself
- [ ] An input keeps its value when the object is announced again, and the owner is not asked again
- [ ] A request for an input that has just been removed is ignored
- [ ] Only the owner can change outputs, also in a patch that sets an input too
- [ ] Types and single objects can describe inputs, with the port type state. Two different descriptions are refused with `conflict`. A type that was saved without inputs gets them
- [ ] The editor knows the values, both for `onInput` and for the owner's own changes. The type check has examples that must be refused
