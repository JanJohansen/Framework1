# 02: Calls with a description

**What to build:** The author of a type describes its calls once. The editor then knows the arguments and the result, and wrong arguments never reach the function.

**Blocked by:** 01

**Status:** ready-for-agent

**Design:** [calls in the protocol](../../../docs/protocol.md#inputs-calls-and-errors-on-objects), [definitions](../../../docs/architecture.md#definitions-on-objects), [the spec](../spec.md#calls)

- [ ] A type or a single object can describe calls: a description, named arguments with a value type each, which can be optional, and the value type of the result
- [ ] Two different descriptions of one call are refused with `conflict`. A type that was saved without calls gets them
- [ ] The SDK checks the arguments before the function runs, and answers `invalid` with a text that names the argument. A missing, an unknown and a wrong argument are all refused. Those that begin with `f1` are not
- [ ] An argument name in a description cannot begin with `f1`
- [ ] The editor knows the arguments and the result in `onCall`. The type check has examples that must be refused
- [ ] A call that nothing describes still works, and its function must say what it expects
