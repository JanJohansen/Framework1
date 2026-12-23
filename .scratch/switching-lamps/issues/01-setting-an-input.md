# 01: Setting an input

**What to build:** A client sets an input on the object of another client. The owner gets the value in a function that belongs to the input, and everybody who follows the object sees what was asked for. Two programs that use the framework SDK on one test hub show it.

**Blocked by:** None (can start immediately)

**Status:** done

**Design:** [inputs in the protocol](../../../docs/protocol.md#inputs-calls-and-errors-on-objects), [owning objects](../../../docs/framework-sdk.md#owning-objects), [the spec](../spec.md#inputs-in-the-hub-and-the-core-db)

- [x] Any approved client can set an input with `patch`. The request is stored, sent to those who subscribe to the object, and passed on to the owner with the name of the client that asked
- [x] An object shows which inputs it has right now. It has those that the owner has given a function for in `onInput`
- [x] An unknown object, an owner that is not connected and an input that the object does not have give `not-found`, `offline` and `not-found`, in that order. A patch with several inputs is accepted or refused as a whole
- [x] The same value is passed on each time somebody asks for it
- [x] F1 sets the timestamp of a request, and `null` as a value gives `invalid`
- [x] The owner can correct, remove and return an input, and is not asked to carry out what it has written itself
- [x] An input keeps its value when the object is announced again, and the owner is not asked again
- [x] A request for an input that has just been removed is ignored
- [x] Only the owner can change outputs, also in a patch that sets an input too
- [x] Types and single objects can describe inputs, with the port type state. Two different descriptions are refused with `conflict`. A type that was saved without inputs gets them
- [x] The editor knows the values, both for `onInput` and for the owner's own changes. The type check has examples that must be refused

## Comments

Built 2026-12-23. The tests are `inputs` in `packages/test-hub/test`, and the examples for the editor are in `types.check.ts`.

Settled while building, and recorded in the design documents:

- `announce` accepts `inputs`, so that an input can be missing or have a value from the start. Without it, a lamp without contact would have its button for a moment.
- An input in `inputs` without a function in `onInput` is an error in the program of the author, and is thrown at once.
- The owner always gets whole values, also when somebody asks for only a part of one.

To know in later tickets: an error from the function of an input is only written to the console until ticket 03.
