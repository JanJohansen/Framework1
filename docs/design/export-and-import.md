# Export and import design

How flows and script types are taken from one F1 to another, or kept as a backup. The owner has agreed on the main lines, 2026-12-25. What is [still open](../../plan/questions.md#export-and-import) must be answered before it is built. How far it is built is in the [plan](../../plan/README.md).

## What can be exported

| What | The file has |
| --- | --- |
| A flow | The flow |
| A folder | All flows and folders in it |
| A script type | Its latest version |
| Everything | All flows, folders and script types, as a backup |

- **The script types that the flows use are included,** in the versions that they use. It is a choice that is on from the start. Without them, the import says which ones are missing.
- **A flow is exported as it is seen in the editor,** so the draft is used when there is one.
- **Current values and history are not included,** only what the user has made.

## The file

One JSON file, whatever is in it, so that there is only one kind to import.

```ts
interface ExportFile {
  format: "f1.export";
  version: 1;
  madeAt: number;
  tree: TreeItem[];                               // folders, and the flows in them
  flows: { id: string; name: string; drawing: Drawing }[];
  scriptTypes: { slug: string; name: string; description: string; category: string; versions: ScriptVersion[] }[];
  /** What the flows use that exists without them, such as lamps, by ID. */
  objects: Record<string, { name: string; type: string[]; room?: string; ports: Record<string, { name: string; portType?: string; valueType?: string }> }>;
}
```

`objects` describes each device well enough to recognise it, to find another one that fits, and to draw it when there is none. It has only the ports that have links.

## Importing

1. The user chooses a file, and a window says what is in it. Nothing has been made yet.
2. A script type that exists already with the same ports and code is used. If one with the same name differs, the user chooses between a new version of it and a type with another name.
3. The window lists the [devices](#devices-that-do-not-exist-here) that do not exist here.
4. The flows are made, in the folder that the user chooses. **They are always new flows, and they are not deployed.** The page says that scripts can do whatever the computer lets them, so that the user looks at them first.

Nothing that exists is changed, except that a script type can get a new version. No node gets that version by itself.

## Devices that do not exist here

The IDs of devices differ from home to home. The idea is that **a device is replaced as a whole, and its links follow**, so that no link has to be drawn again:

- **The flow is always imported whole.** A device that does not exist is a node in the drawing all the same, with its name, its ports and all its links, and is marked as missing. The user sees what the flow was made for.
- **A missing node has the button "Replace",** which lists the objects here that fit, the best first. All links of the node move to the one that is chosen.
- **The window of the import has the same choice** for all missing devices at once, with a suggestion for each: the one with the same ID, or else the same name, or else none. It can be skipped, and be done later in the flow.
- **A device that is used in several places** is chosen once in the window, and then replaced in all of them.
- **A link goes to the port with the same name,** if that can be linked. Otherwise it goes to the only port that fits, if there is just one. A link that finds no port stays at the node and is marked, and the user chooses the port or removes the link.

"Replace" is there for every device in a flow, and not only after an import. When a lamp breaks and gets a successor, its links can so be moved in one step.
