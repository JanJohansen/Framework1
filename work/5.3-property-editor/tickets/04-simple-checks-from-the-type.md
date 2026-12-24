# 04: Simple checks from the type

**What to build:** The property editor checks a value against what its type allows, before it is sent, and leaves the rest to the owner.

**Blocked by:** 01

**Status:** not started

**Design:** [Configuration](../../../docs/core-db.md#configuration)

- [ ] A number is checked against its minimum and maximum when the type gives them
- [ ] A choice is checked against the choices of the type
- [ ] A text that is required is not empty
- [ ] The checks are plain functions of the Explorer plugin, tested without the page
- [ ] A value that passes the checks is still sent, since only the owner can judge it
