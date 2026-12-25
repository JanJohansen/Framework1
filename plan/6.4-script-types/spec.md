# Spec: script types

A script is made once and used in many places, in different flows. When it is changed, the user decides which of those places get the change.

This is being designed. What is agreed is below, and the rest is in the [open questions](../questions.md#script-types). There are no tickets yet.

## Decisions

By the owner, 2026-12-25:

- **Not every script is a type.** A new script belongs to its flow, and a button makes it a type.
- **A new version is made when the user presses a button,** such as "Update type", and not each time something is saved. Until then, the change is only in the node where it is edited, where it can be tried.
- **The user chooses which nodes get the new version,** in a list of all that have an earlier one. The others go on as they are.
- **When a port is gone in the new version,** the list says which links would be lost, and those nodes are not chosen from the start.
- **When a port has got another name,** it gets it everywhere, and the links follow it.
- **Each node is an instance of its own,** with its own script-local values and outputs.

## How it could work

A script type is an object that is saved in F1, with a name, a category, ports and code. It is listed under Nodes like the ready-made ones. A node in a drawing says only which type and version it is, such as `script.room-light@3`. A version never changes. Each port has an identity besides its name, so that a new name is not seen as one port that is gone and another that is new.
