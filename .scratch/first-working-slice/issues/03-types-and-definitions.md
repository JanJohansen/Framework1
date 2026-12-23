# 03: Types and definitions

**What to build:** A plugin author defines a type once and gets its ports and values checked in the editor. Everyone else can read the definition while F1 runs. A single object can also describe ports of its own.

**Blocked by:** 01

**Status:** ready-for-agent

**Design:** [types](../../../docs/architecture.md#types), [value types](../../../docs/architecture.md#value-types), [shared types](../../../docs/architecture.md#shared-types), [defining types](../../../docs/framework-sdk.md#defining-types)

- [ ] `defineType` and `defineValueType` return plain data
- [ ] The type check refuses a wrong output, a wrong value and a misspelled choice, also on an object with several types. The repo has examples that must be refused, and the type check fails if one is accepted
- [ ] The types work with TypeScript 6. The earlier sketch was only tried with 7.1
- [ ] The standard value types exist with their options, and so do the shared types for lamps and `rgb-color@1`
- [ ] A type becomes an object, such as `type/lamp@1`, the first time an object uses it. Value types do the same. F1 owns them all
- [ ] An object can have a `definition` of its own, in the same form as a type
- [ ] If two definitions of the same port are identical, the object gets one port. If they differ, the object is refused with an error that names the port and both sources
- [ ] A type that defines an output called `error` is refused, and so is a default value on an output
