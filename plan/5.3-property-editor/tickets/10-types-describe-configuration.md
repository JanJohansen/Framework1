# 10: Types describe configuration

**What to build:** A type, or a single object, can describe its configuration fields, with their value types, defaults, and whether a text is secret. Ticket 01 stores configuration, but nothing describes it yet.

**Blocked by:** 01. It is needed by 02, 04 and 05, so it comes before them. It was added after the owner's answers, since the design in [Configuration](../../../docs/design/core-db.md#configuration) assumes it.

**Design:** [Configuration](../../../docs/design/core-db.md#configuration), [definitions](../../../docs/design/framework-sdk.md)

- [x] A definition has a `config` part, with a value type, a default, a description and `secret` for each field
- [x] `secret: true` is allowed only on a text (`string@1`), and a default must fit the value type
- [x] The configuration described by the types of an object and its own definition is read with `get` on `id:config`, with the defaults filled in for the fields that have no value
- [x] A value that does not fit the form of a described field is refused with `invalid`; an undescribed field is accepted, since the owner decides
- [x] The configuration that is stored is only what was changed, so that a new default reaches those that have not changed it

**Notes**

- `ConfigDefinition` is in the protocol. `readConfigFields` and `describedConfig` are in `packages/core-db/src/definitions.ts`. Like ports, a field's description is optional, but when it is given it must be a text.
- `get` on `id:config` gives the defaults with the stored values on top (`withDefaults` in `core-db.ts`). With nothing set and nothing described, it is `{}`.
- The form of a value is checked with `problemWithValue`, which is the simple check of ticket 04. The Core DB uses it on change, so the check in the editor is the same function, which the SDK must export for the Explorer.
