# 02: Calls with a description

**What to build:** The author of a type describes its calls once. The editor then knows the arguments and the result, and wrong arguments never reach the function.

**Blocked by:** 01

**Status:** done

**Design:** [calls in the protocol](../../../docs/protocol.md#inputs-calls-and-errors-on-objects), [definitions](../../../docs/architecture.md#definitions-on-objects), [the spec](../spec.md#calls)

- [x] A type or a single object can describe calls: a description, named arguments with a value type each, which can be optional, and the value type of the result
- [x] Two different descriptions of one call are refused with `conflict`. A type that was saved without calls gets them
- [x] The SDK checks the arguments before the function runs, and answers `invalid` with a text that names the argument. A missing, an unknown and a wrong argument are all refused. Those that begin with `f1` are not
- [x] An argument name in a description cannot begin with `f1`
- [x] The editor knows the arguments and the result in `onCall`. The type check has examples that must be refused
- [x] A call that nothing describes still works, and its function must say what it expects

## Comments

Built 2026-12-23. The tests are `described-calls` in `packages/test-hub/test`, and the examples for the editor are in `types.check.ts`.

Settled while building, and recorded in the design documents:

- The form of a description: `calls: { blink: { description, arguments: { times: { valueType, description, optional } }, result } }`. There is no `portType`, since only a call can be in `calls`.
- A call that is described without a `result` always gives `null`, so that nothing is sent by accident.
- All names that begin with `f1` are reserved, not only `f1Timeout`.

To know in later tickets: the editor does not know the arguments and the result where a call is made, since `f1.call` only gets an address.
