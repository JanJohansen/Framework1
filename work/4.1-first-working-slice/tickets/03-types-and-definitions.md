# 03: Types and definitions

**What to build:** A plugin author defines a type once and gets its ports and values checked in the editor. Everyone else can read the definition while F1 runs. A single object can also describe ports of its own.

**Blocked by:** 01

**Status:** done

**Design:** [types](../../../docs/architecture.md#types), [value types](../../../docs/architecture.md#value-types), [shared types](../../../docs/architecture.md#shared-types), [defining types](../../../docs/framework-sdk.md#defining-types)

- [x] `defineType` and `defineValueType` return plain data
- [x] The type check refuses a wrong output, a wrong value and a misspelled choice, also on an object with several types. The repo has examples that must be refused, and the type check fails if one is accepted
- [x] The types work with TypeScript 6. The earlier sketch was only tried with 7.1
- [x] The standard value types exist with their options, and so do the shared types for lamps and `rgb-color@1`
- [x] A type becomes an object, such as `type/lamp@1`, the first time an object uses it. Value types do the same. F1 owns them all
- [x] An object can have a `definition` of its own, in the same form as a type
- [x] If two definitions of the same port are identical, the object gets one port. If they differ, the object is refused with an error that names the port and both sources
- [x] A type that defines an output called `error` is refused, and so is a default value on an output

## Comments

Built 2026-12-23. The tests are `types.test.ts` in `packages/test-hub/test`, and the examples that must be refused in the editor are `types.check.ts` in the same folder.

Settled while building, and recorded in the design documents:

- An existing type can be changed freely by the plugin whose name it begins with. Others can only add ports.
- "Identical" includes the description of the port. This is easy to loosen if it turns out to be a nuisance.
- The standard value types have no objects of their own. Only those made with `defineValueType` do.
- A client cannot have a name that F1 uses for its own objects, such as `type`.
- The hub no longer asks the owner for an output that is described as a state.

Not built, because the rest of it is not in this slice: `inputs`, `calls`, `callOuts` and `config` in a definition give `invalid`, with a text that says so.

To know in later tickets:

- **07:** types are kept in memory only, until persistent objects are saved.
- **08:** the SDK remembers which definitions it has sent. After a new connection it must send them again.
