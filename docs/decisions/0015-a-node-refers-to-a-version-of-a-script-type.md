# 0015: A node refers to a version of a script type, and a version never changes

**Status:** proposed, 2026-12-25. It follows from what the owner has decided, and is accepted with the [design](../design/script-types.md).

## Context

A script is used in many flows, and the owner has decided that the user chooses which nodes get a change. Nodes of the same type can therefore run different code for a long time.

## Decision

The drawing says only which type and version a node has, such as `flow.script.room-light@3`. The ports and the code are in the type. Each change that is given to the type makes a new version, and those that exist are never changed.

## Considered options

- **Each node has a copy of the code.** A flow would then not depend on anything else, but it could not be seen for sure which nodes have the same code.
- **All nodes follow the latest version.** That is simplest, but one mistake would reach every room at once.
- **The version goes up only when a change breaks something,** as for other types in F1. The same number could then stand for different code.

## Consequences

- A flow cannot run without its types, so exporting a flow must be able to include them.
- Old versions must be cleaned up when nobody uses them.
- Going back to an earlier version is only a change of a number, while that version exists.
