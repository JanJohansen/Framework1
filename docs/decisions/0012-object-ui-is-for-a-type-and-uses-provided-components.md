# 0012: Object UI is for a type, and is built with components that others provide

**Status:** accepted by the project owner, 2026-12-24, as [answers to questions](../../plan/5.4-object-ui-from-plugins/spec.md#decisions). The assistant has filled in the details on behalf of the owner, who has not looked at them yet.

## Context

A plugin should be able to change as little or as much as it wants of how its objects look. Several plugins can have an opinion about the same object, and each plugin's UI is compiled on its own. If each contained its own copy of a switch or a row, they would look different as soon as one of them was not compiled again.

## Decision

- **An object UI is registered for an object type** and the template that it fills. The page collects them, and knows nothing about what they are for. The same function will be used for nodes in a flow.
- **The Explorer decides which one is shown,** by the order of the types of the object, then its owner, then the order of installation. The generic look can always be chosen.
- **Controls, rows, cards and graphs are templates too.** A plugin imports a name with a version. The framework SDK has the controls, and the page provides them. The Explorer SDK has the rest, and the Explorer provides it.

## Considered options

- **Ordinary components in the SDK.** Simpler, but every plugin would contain its own copy, with the look of the day it was compiled.
- **UI for a single object.** Nobody has needed it, and an object can get a type of its own.
- **Slots that only replace.** Adding a graph below a value would then mean to build the whole row again, and to miss every later improvement of it.

## Consequences

- The names of the slots and the properties of the components are promises to other developers. Changing one means a new version.
- A component of the Explorer cannot be used where there is no Explorer.
