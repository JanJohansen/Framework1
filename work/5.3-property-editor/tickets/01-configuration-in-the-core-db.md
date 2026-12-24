# 01: Configuration in the Core DB

**What to build:** An object has configuration, which is stored, which only an administrator can change, and which the owner receives.

**Blocked by:** none

**Status:** not started

**Design:** [Configuration](../spec.md#configuration), [Core DB configuration](../../../docs/core-db.md#configuration), [ADR 0007](../../../docs/adr/0007-administrators-change-configuration-and-user-tags.md)

- [ ] The `config` output of an object holds its configuration, with defaults from the type filled in
- [ ] Only the values a user has changed are stored, so that a better default reaches everyone who has not changed a field
- [ ] An administrator changes `config` with a patch; any other client gets `not-allowed`
- [ ] The owner receives the change as a patch of `config`
- [ ] A value that the owner refuses is kept, so that the user can correct it
- [ ] Stored values survive a restart of F1
- [ ] The Core DB does not check the values beyond what the types allow for the form of the value
