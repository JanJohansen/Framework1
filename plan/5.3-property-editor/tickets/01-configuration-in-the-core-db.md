# 01: Configuration in the Core DB

**What to build:** An object has configuration, which is stored, which only an administrator can change, and which the owner receives.

**Blocked by:** none

**As built:** Except the defaults from the type (see the notes)

**Design:** [Configuration](../spec.md#configuration), [Core DB configuration](../../../docs/design/core-db.md#configuration), [ADR 0007](../../../docs/decisions/0007-administrators-change-configuration-and-user-tags.md)

- [ ] The `config` part of an object holds its configuration, with defaults from the type filled in. Not done: types cannot describe configuration fields yet (`config` is still "not built" in `definitions.ts`)
- [x] Only the values a user has changed are stored, so that a better default reaches everyone who has not changed a field
- [x] An administrator changes `config` with a patch; any other client gets `not-allowed`
- [x] The owner receives the change as a patch of `config`
- [x] A value that the owner refuses is kept, so that the user can correct it
- [x] Stored values survive a restart of F1
- [x] The Core DB does not check the values beyond what the types allow for the form of the value

**Notes**

- `config` is a part of the object, like `inputs`. It holds only what an administrator has set. Set in `packages/core-db/src/core-db.ts` (`configure`), kept in the saved data (`configs` table), and the hub checks the administrator in `changeConfig` (`packages/core/src/hub.ts`).
- The owner is sent the change as a patch of `config` when it is connected. The browser test of ticket 09 and the SDK in ticket 05 will show that the owner can read it. The owner's own patch of `config` is refused with `not-allowed`.
- A configuration set before the object existed is given to the object when it is announced again. That is how a lamp keeps its configuration after a restart of F1, when it is not saved.
- Defaults from the type come when types can describe configuration fields. That is a change to `definitions.ts` and the SDK types, and is not part of this ticket.
