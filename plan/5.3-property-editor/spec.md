# Spec: the property editor

The design was answered by the project owner on 2026-12-24, and the owner asked for the step to be built in one go, with a full review afterwards and before [5.4](../README.md#steps-and-parts).

This is the third of the four parts of step 5 in the [plan](../README.md#steps-and-parts). A developer or an administrator can change an object in the Explorer: its configuration, its user tags, its inputs, and its calls. Nothing could be changed before this part; the Explorer only read.

[Explorer design](../../docs/design/explorer.md) · [Configuration in the Core DB](../../docs/design/core-db.md#configuration) · [Inputs, calls and errors](../../docs/design/protocol.md#inputs-calls-and-errors-on-objects) · [Decision: administrators change configuration and user tags](../../docs/decisions/0007-administrators-change-configuration-and-user-tags.md) · [Glossary](../../GLOSSARY.md)

## Problem Statement

The Explorer shows every object and what it is doing, but a user who wants to change a lamp's transition time, tag a sensor with a room, switch a lamp on, or run a blink call has to leave for another tool or write code. The Core DB has a place for configuration, which is not built yet, and no place for tags that a user adds, which does not exist yet. A value that the owner refuses leaves the user with no reason.

## Solution

The right panel of an object gets a property editor with four parts:

- **Configuration**, the settings of the object, with a control for each field. Only administrators can change it.
- **Tags of the user**, which an administrator adds and removes. They are kept apart from the tags that the owner gives the object.
- **Inputs**, which anyone can set, with a control for each one.
- **Calls**, which anyone can run, with a field for each argument and the result or error.

Debug ports are shown as well, read only, in a section that is closed at first.

## Decisions

These are the answers of the project owner, and the rules that follow from them.

1. **The editor covers configuration, tags, inputs and calls.** Nothing else is changed from the Explorer.
2. **Only administrators change configuration and user tags.** The hub refuses any other client with `not-allowed`. Everyone else sees the values and the tags without controls. Inputs and calls are open to every approved client, as before.
3. **User tags are kept apart from owner tags.** The owner's tags stay where they are, and cannot be changed by a user. The user's tags are stored by the Core DB under the object, and are shown under their own heading.
4. **The owner's error is shown next to a refused field.** A value that the owner refuses stays where the user put it, and the text from the owner's `error` output is shown next to the field. The Core DB does not check the value, so the editor makes only the simple checks that the type allows, such as a range or a choice, and leaves the rest to the owner.
5. **Debug ports can be shown in the Explorer, read only.** They are in a section that is closed at first.
6. **Clean-up of deleted objects is not part of this step.** Saved configuration and tags of an object that is gone are left alone, and listed under [later](#later).
7. **The object UI is defined per type, not per object.** That is step 5.4 and is not built here. The editor here is the generic one.
8. **Only the Explorer for now.** Settings can be changed in type-specific UIs later, and reuse of the editor is for later.

## Implementation Decisions

### Configuration

- The Core DB stores configuration under the object's ID, as `config` in the design of [Configuration](../../docs/design/core-db.md#configuration). It stores only what a user changed. A default comes from the type, and is filled in when the value is read.
- The `config` output is a state. Its fields are the types' configuration fields with their value types. Its value is what is stored, with defaults filled in.
- A change is a `patch` to the address of the object with `config`. The hub accepts it only from an administrator, and then passes it to the owner as a patch of `config`, so that the owner can use it. The owner's answer is an error or nothing.
- A text marked `secret: true` is sent only to the owner of the object, and for a plugin object to that plugin. Everyone else sees only whether it is set.
- A refused value is kept in the Core DB, so that the user can correct it, as the design says.

### User tags

- The Core DB stores user tags as `userTags` under the object, with the same form as `tags`: a list of texts for each tag.
- A change is a `patch` of `userTags` by an administrator. The hub refuses any other client.
- The Explorer finds objects by user tags too. The filter and the search treat them as tags. The panel shows owner tags and user tags under separate headings.

### Inputs and calls

- Setting an input and running a call already exist in the protocol. The Explorer sends them with the controls described in the type.
- A refused input or call shows the owner's error next to the field.

### Where the rules are

- The rules for configuration and user tags are tested in `packages/test-hub/test`, with administrators and approved clients.
- The checks of the editor are plain functions of the Explorer plugin, tested without the page.

## Testing Decisions

| What | How it is tested |
| --- | --- |
| Configuration: stored, defaults filled in, secret text kept from others, refused for non-administrators | Clients on a test hub, as in the tests of the Core DB |
| User tags: stored apart from owner tags, changed by administrators only | Clients on a test hub |
| The checks of the editor, from the type | Plain functions of the Explorer plugin |
| The panel: controls, owner's error next to a field, debug section | The finished page in Edge, in the browser test |

## Out of Scope

- Enabling a configuration field as an input (a link). It is in [the design](../../docs/design/core-db.md#configuration), and is built in a later ticket of this step if the owner wants it now; see the tickets.
- Clean-up of deleted objects.
- The object UI of a type (5.4).
- Recording settings and policies (`recording`), which stay "not built yet" in the Core DB.

## Later

- Clean-up of saved configuration and tags of objects that are gone.

## Tickets

| Ticket | Status |
| --- | --- |
| 1 [Configuration in the Core DB](tickets/01-configuration-in-the-core-db.md) | Done (defaults from the type later) |
| 2 [Secret configuration](tickets/02-secret-configuration.md) | Done (logs and history not yet checked) |
| 3 [User tags](tickets/03-user-tags.md) | Done in the Core DB and hub (Explorer part in 6) |
| 4 [Simple checks from the type](tickets/04-simple-checks-from-the-type.md) | Done (required text not built) |
| 5 [The property editor](tickets/05-the-property-editor.md) | Mostly done (owner's error next to a field open) |
| 6 [User tags in the panel](tickets/06-user-tags-in-the-panel.md) | Done |
| 7 [Inputs and calls with controls](tickets/07-inputs-and-calls-with-controls.md) | Mostly done (input refusal next to the input open) |
| 8 [Debug ports, read only](tickets/08-debug-ports-read-only.md) | Done |
| 9 [The whole step in the browser](tickets/09-the-whole-step-in-the-browser.md) | Mostly done (device view and owner refusal open) |
| 10 [Types describe configuration](tickets/10-types-describe-configuration.md) | Done |
