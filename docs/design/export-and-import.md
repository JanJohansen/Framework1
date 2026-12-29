# Export and import design

How flows and script types are taken from one F1 to another, or kept as a backup, and how a device in a flow is replaced by another one. The owner decided [the main lines](../../plan/6.5-export-and-import/spec.md#decisions), 2026-12-25. How far it is built is in the [plan](../../plan/README.md). It builds on the [flow design](flows.md) and the [script type design](script-types.md).

## What can be exported

| What | From | The file has |
| --- | --- | --- |
| A flow | Its menu in the tree | The flow |
| A folder | Its menu in the tree | The folder, with all flows and folders in it |
| A script type | Its window | Its latest version |
| Everything | The menu above the tree | All flows and folders, and all versions of all script types, as a backup |

- **The script types that the flows use are included,** in the versions that they use. It is a choice that is on from the start. Without them, the import says which ones are missing.
- **A flow is exported as it is seen in the editor,** so the draft is used when there is one.
- **Current values and history are not included,** only what the user has made. A backup does not have the rest of F1 either, such as approved clients, configuration and tags.
- **The file says something about the home:** the names, types and tags of the devices, such as their rooms, that the flows use. The window says so.

The page makes the file, since it has everything that is needed.

## The file

One JSON file, such as `Evening lights.f1.json`, whatever is in it, so that there is only one type to import.

```ts
interface ExportFile {
  format: "f1.export";
  version: 1;
  madeAt: number;
  tree: TreeItem[];                               // folders, and the flows in them
  flows: { id: string; name: string; drawing: Drawing }[];
  scriptTypes: { slug: string; name: string; description: string; notes?: string; category: string; versions: ScriptVersion[] }[];
  /** What the flows use that exists without them, such as lamps, by ID. */
  objects: Record<string, { name: string; type: string[]; tags?: Record<string, string[]>; definition: Definition }>;
}
```

`objects` describes each device well enough to recognise it, to find another one that fits, and to draw it when there is none. `definition` has the same form as [that of an object](../architecture.md#definitions-on-objects), with only the ports that have links.

## Importing

1. The user chooses a file with "Import" in the menu above the tree or in that of a folder, and a window says what is in it. Nothing has been made yet.
2. A script type that is here already with the same ports and code is used. It is recognised by its ID, or else by its name. One that is here keeps its own notes. If it differs, the user chooses between a new version of it and a type with another name, such as "Room light 2".
3. The window lists the [devices](#devices-that-do-not-exist-here) that do not exist here.
4. The flows are made, in the folder that the user chooses. When the import was started from the menu of a folder, that one is chosen already. **They are always new flows, and they are not deployed.** The page says that scripts can do whatever the computer that runs F1 lets them, so that the user looks at them first.

Nothing that exists is changed, except that a script type can get a new version. No node gets that version by itself.

- **One call makes everything:** `importFile` of `flow/engine`, which is only [for administrators](protocol.md#calls-that-are-for-administrators). It gets the file with the devices replaced already, and checks all of it before anything is made. A file with something wrong in it therefore leaves nothing behind.
- **A new script type keeps the numbers of its versions and the keys of its ports,** so that a later file from the same home is recognised.
- **A node that shows a block of another flow in the file** leads to the new flow.
- **A file from a newer version of F1 is refused.** Blocks from an earlier version of the flow plugin become those that there are now.

There are two examples. [low-batteries.f1.json](../../plugins/flow/examples/low-batteries.f1.json) has a script that finds all devices with a [low battery](notifications.md#scripts-that-find-objects) and tells about them. The other is [adjacent-rooms.f1.json](../../plugins/flow/examples/adjacent-rooms.f1.json): lights that dim up in the rooms beside the one where somebody moves, from an idea of the owner. Each room is a node of the same script type. The motion sensors are toggles, and no lamps are linked, so that it can be tried without affecting the home.

## Devices that do not exist here

The IDs of devices differ from home to home. **A device is replaced as a whole, and its links follow**, so that no link has to be drawn again:

- **The flow is always imported whole.** A device that does not exist is a node in the drawing all the same, with its name, its ports and all its links, and is marked as missing. The node keeps the description from the file, in `described`, so that it can be drawn, replaced and exported again.
- **The window of the import lists all missing devices,** with a suggestion for each: the only one here with the same name and type, or else none. The user can choose another one, or none, and do it later in the flow.
- **A device that is used in several places** is chosen once in the window, and then replaced in all of them.

## Replacing a device

**Every device in a flow has the button "Replace"** in the panel on the right, and not only one that is missing. When a lamp breaks and gets a successor, its links can so be moved in one step.

- **A window lists the objects here,** those of the same type first, and among them those that most links can follow to. Each line says how many. The first type of an object, such as `light@1`, is the one that counts.
- **When several nodes in the flow show the device,** all of them are replaced, unless the user chooses otherwise.
- **A link goes to the port with the same name.** Otherwise it goes to one that is called the same on the page, such as "Brightness", since the names from Home Assistant contain that of the device. Otherwise it goes to the only port that fits, if there is just one. [What fits](flows.md#which-ports-can-be-linked) is decided as when a link is drawn, and two states never end at the same input.
- **A link that finds no port stays at the node and is marked.** Its panel offers the ports that fit, and it can also be removed.
- **It is one step to undo,** and takes effect when the flow is deployed.
- **The other flows can get it too,** such as when a lamp breaks. The window says which ones have the device, and the choice is off from the start. They get the change in their drafts, so nothing runs before the user deploys them. Undo works only in the open flow, and in the others "Discard" goes back to what was deployed.
- **A flow that somebody else changes at the same moment is left alone,** and the page says so.
