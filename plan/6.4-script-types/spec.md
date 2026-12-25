# Spec: script types

A script is made once and used in many places, in different flows. When it is changed, the user decides which of those places get the change.

[Script type design](../../docs/design/script-types.md) · [Flow design](../../docs/design/flows.md) · [ADR 0015](../../docs/decisions/0015-a-node-refers-to-a-version-of-a-script-type.md)

## What it does

- A script gets a button that makes it a type, which is then listed with everything else that can be put in a flow.
- A node of a type can be changed and tried in one place, and "Update type" then makes a new version.
- A list shows all nodes with an earlier version, and the user chooses which of them get the new one.
- An input that nothing is linked to can have a default value, such as the number of minutes a light stays on.

## Decisions

By the owner, 2026-12-25:

- **Not every script is a type.** A new script belongs to its flow, and a button makes it a type.
- **A new version is made when the user presses a button,** such as "Update type", and not each time something is saved. Until then, the change is only in the node where it is edited, where it can be tried.
- **Every press gives a new version number,** always.
- **The user chooses which nodes get the new version,** in a list of all that have an earlier one. The others go on as they are.
- **When a port is gone in the new version,** the list says which links would be lost, and those nodes are not chosen from the start.
- **When a port has got another name,** it gets it everywhere, and the links follow it. The code is changed too, and undo takes it back.
- **Each node is an instance of its own,** with its own script-local values and outputs.
- **What differs from place to place is written on the node,** as a default value of an input that nothing is linked to. The type gives the value that a new node begins with.
- **A node is updated both in what runs and in the draft,** so that other changes in the flow are not deployed with it.
- **An old version is removed by itself** when no drawing has it and it is not the latest. A setting of the flow plugin says when: at once, when F1 starts, or on demand with a button.
- **When two nodes are changed at the same time,** nothing is merged. The page says that there is a newer version, and the user chooses between a version of this node, a new type and discarding the changes.

- **What a flow makes itself is called a block** for now. The owner does not love the name, but has found none that is better.

By the assistant, and confirmed by the owner with the design, 2026-12-25:

- **Devices have no default values,** since a deploy would then change things in the home by itself.
- **A flow starts again when one of its nodes gets a new version.**
- **The version of a node can be chosen in its panel,** so that one can go back to an earlier one while it exists.
- **From the start, old versions are removed when the flow engine starts,** so that undo works until then.
- **A type can only be removed when no node has it.**

By the owner after trying it, 2026-12-25:

- **The type is called "Boolean",** a fixed value is called a default value, and "All or any" is two blocks, And and Or.
- **The configuration of a plugin is shown in Admin too,** with a button in the list of plugins, in the same form as everywhere else.

By the assistant:

- **And and Or have the setting "Opposite result",** since "none is true" could otherwise not be said any more.

## Out of scope

Exporting and importing types, which is the [next part](../questions.md#export-and-import), a code editor with colours, which is step 7, and showing what differs between two versions.

## Tickets

| Ticket | Status |
| --- | --- |
| [01 A name for what flows make](tickets/01-a-name-for-what-flows-make.md) | Done |
| [02 Fixed values](tickets/02-fixed-values.md) | Done |
| [03 Renaming ports in the code](tickets/03-renaming-ports-in-the-code.md) | Done |
| [04 Making and using a type](tickets/04-making-and-using-a-type.md) | Done |
| [05 New versions](tickets/05-new-versions.md) | Done |
| [06 Choosing who gets it](tickets/06-choosing-who-gets-it.md) | Done |
| [07 Check and clean up](tickets/07-check-and-clean-up.md) | Done |
| [08 Boolean, And, Or and default values](tickets/08-boolean-and-or-default-values.md) | Done |
| [09 The configuration of a plugin in Admin](tickets/09-configuration-of-a-plugin-in-admin.md) | Done |
