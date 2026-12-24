# 04: Simple checks from the type

**What to build:** The property editor checks a value against what its type allows, before it is sent, and leaves the rest to the owner.

**Blocked by:** 01

**As built:** Except the required text (no value type says a text is required yet, so there is nothing to check)

**Design:** [Configuration](../../../docs/design/core-db.md#configuration)

- [x] A number is checked against its minimum and maximum when the type gives them
- [x] A choice is checked against the choices of the type
- [ ] A text that is required is not empty (not built: no type can say a text is required; a later ticket adds it to the types)
- [x] The checks are plain functions of the Explorer plugin, tested without the page (`plugins/explorer/src/ui/configuration.ts`)
- [x] A value that passes the checks is still sent, since only the owner can judge it (the checks are tested to pass what is left to the owner)
