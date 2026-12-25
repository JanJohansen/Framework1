# Spec: export and import

Flows and script types are saved as files, and are read into the same F1 or another one. A device in a flow is replaced by another one in one step, also when nothing has been imported.

[Export and import design](../../docs/design/export-and-import.md) · [Flow design](../../docs/design/flows.md) · [Script type design](../../docs/design/script-types.md)

## What it does

- Every device in a flow has a button "Replace", which moves all its links to another device.
- A flow, a folder, a script type or everything is exported as one JSON file.
- A window shows what a file has before anything is made from it, and which devices do not exist here. Each can be replaced there, or later in the flow.

## Decisions

By the owner, 2026-12-25:

- **A missing device is replaced as a whole,** and its links follow.
- **"Replace" is there for every device in a flow,** and not only for one that is missing. It lists the devices of the same type first.
- **Everything can be exported as a backup:** all flows, folders and script types. A backup of the rest of F1 is another task.
- **Only inputs have default values,** and not the outputs of a script.
- **Imported flows are always new,** and are not deployed.
- **A file can be imported from the menu of a folder,** and comes in it.
- **A device can be replaced in all flows at once,** as a choice in the window of "Replace". The other flows get it in their drafts, and the user deploys them.

By the assistant:

- **The engine makes everything of a file in one call,** and checks all of it first, so that a file that is wrong leaves nothing behind.
- **A node keeps the description of its device from the file,** so that a missing one can be drawn, replaced and exported again.
- **A flow that has the same device in several nodes** gets all of them replaced together, unless the user chooses otherwise.

## Out of scope

A backup of configuration, clients and history. It is in [Next](../README.md#next).

## Tickets

| Ticket | Status |
| --- | --- |
| [01 Replacing a device](tickets/01-replacing-a-device.md) | Done |
| [02 Exporting](tickets/02-exporting.md) | Done |
| [03 Importing](tickets/03-importing.md) | Done |
| [04 Missing devices in the import](tickets/04-missing-devices-in-the-import.md) | Done |
| [05 Check and clean up](tickets/05-check-and-clean-up.md) | Done |
| [06 Importing into a folder](tickets/06-importing-into-a-folder.md) | Done |
| [07 Replacing a device in all flows](tickets/07-replacing-in-all-flows.md) | Done |
