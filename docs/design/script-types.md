# Script type design

How a script is made once and used in many places. It builds on the [flow design](flows.md). What the code can use is in the [script API](script-api.md). The owner decided [the main lines](../../plan/6.4-script-types/spec.md#decisions), 2026-12-25. How far it is built is in the [plan](../../plan/README.md). Terms are defined in the [glossary](../../GLOSSARY.md).

## What a script type is

A script type is a persistent live object of the plugin `flow`, such as `flow/script-types/room-light`, with the type `flow.script-type@1`. It has a name, a description, notes, a category and its versions.

```ts
interface ScriptVersion {
  number: number;       // 1, 2, 3 …
  madeAt: number;
  inputs: TypePort[];   // calls, outputs and events in the same way
  code: string;
}

/** `key` stays when the port gets another name. `startsWith` is the default value that a new node begins with. */
interface TypePort { key: string; name: string; valueType: string; startsWith?: unknown }
```

- **A version never changes.** What a node runs is therefore known from its number.
- **Each press of "Update type" gives the next number,** also when the change breaks nothing. This differs from [other types](../architecture.md#types), whose version goes up only when a change would break something. Here, the user must be able to see which code runs.
- **The description is a sentence, and the notes are a longer text** about what the type does, how it works and what is good to know. They are the output `notes`, of at most 10,000 characters. They are about the type and not about a version, so writing them makes no new version, and takes effect without a deploy.
- **The ID stays** when the type is renamed, as that of a flow does.

## In a flow graph

A node of a type has the type and version instead of the code:

```ts
{ id: "n3", x: 40, y: 80, type: "flow.script.room-light@3", settings: {}, values: { minutes: 10 } }
```

- **Each node is an instance of its own,** with its own object, script-local values and outputs.
- **A node that has been changed** has its own ports and code in `settings` as well. It still says which version it was made from, and is marked as changed. It can be deployed, so that the change can be tried in one place.
- **A changed node can go three ways:** "Update type" makes a new version of it, "Discard changes" goes back to its version, and "Make it a script of its own" ends its relation to the type.
- **The version of a node can be chosen in its panel,** also an earlier one while it exists. It is a change of the draft like any other.

See [ADR 0015](../decisions/0015-a-node-refers-to-a-version-of-a-script-type.md).

## On the page

- **The panel on the right** has a part about the type while a script is selected. It has the button that makes a script a type, or the name of the type, the version, and what can be done with a node that has been changed. The notes are below it, and at the left in the [large window](code-editor.md#two-places-for-the-same-code), so that they are seen beside the code. They can be changed in both places, and are saved shortly after the user stops writing.
- **The tab Blocks** lists the types in their categories. A new node gets the latest version.
- **A window** shows one type: its name, category, description and notes, which can be changed there, and where it is used. It is opened from the panel or from the list, and by itself after a new version when other nodes have an earlier one.
- **A node without a name of its own** is called what its type is called.
- **A node whose version is gone** says so, and another version can be chosen in the panel.

## Default values

An input of a block can have a default value, written in the panel on the right. It is used while nothing is linked to the input.

- **It is in the flow graph,** in `values`, so it takes effect when the flow is deployed.
- **When the flow starts, the input has the default value,** and not one that a removed link left behind. A default value that is taken away leaves nothing behind either.
- **The node in the flow graph shows it** with a sign in front, such as `= 10`.
- **A link takes over.** The default value is kept in the flow graph, and is used again when the link is removed.
- **A new node gets those of its type.** Changing them in the type later does not change nodes that exist, but an input that is new in a version comes with its value.
- **Existing objects have none,** such as a lamp. A deploy would otherwise change things in the home by itself. "Set value" does it when something happens.

## Making a new version

"Update type" in a changed node does this:

1. If the type has a newer version than the one that the node was made from, the page says so. The user can make a new version of this node anyway, without what the newer one changed, make a new type of it, or discard the changes. Nothing is merged.
2. The new version is saved, and the node has it.
3. If other nodes have an earlier version, a list shows them, in all flows. Each line says the flow, the node, its version, and which links would be lost. The node that the version was made from is there too while its flow has not been deployed, since what runs still has the earlier one.
4. The user chooses which of them get the new version. All are chosen from the start, except those that would lose a link and those that are changed. A changed node that is chosen loses its changes, and the list says so.

The list can be opened again from the type.

### What happens to a node that gets it

- **Both flow graphs of its flow are changed,** the one that runs and the draft. Other changes in the draft stay undeployed. A flow without a draft does not get one.
- **Links follow a port that has another name,** since its `key` is the same. Links to a port that is gone are removed.
- **The node keeps its values,** and the history of the ports that keep their names.
- **The flow starts again,** as when it is deployed, so the script-local values of all its scripts are reinitialized. A disabled flow stays so.
- **Each flow is changed for itself.** If one cannot be, it stays as it was, and the list says why.

### When an agent makes it

An [AI agent](mcp.md#flows-and-scripts) makes types and new versions with `save_script_type`. No node that exists gets the new version by that. The user chooses them in the list above, or an agent with the level [Run](mcp.md#run-and-control) does it for those that lose nothing. A port that keeps its name keeps its `key`, and an agent that gives one another name says the `key` that it had. The agent reads the notes with the code, and is asked to keep them true. With only `notes`, `save_script_type` makes no new version.

## Renaming a port

When a port of a script gets another name, the code follows: `inputs.old` becomes `inputs.new`. Undo takes back both. It happens when the user leaves the field, so that the names in between do not count. Names that the code takes out in another way, such as `const { old } = inputs`, are not found, and the script then says that there is no such port.

## Removing

- **An old version** is removed when no flow graph has it, neither one that runs, a draft, nor one that [can be brought back](flows.md#what-an-agent-deploys), and it is not the latest. The user chooses when, in the configuration of `flow/engine`:

  | `removeOldVersions` | Old versions are removed |
  | --- | --- |
  | `onStart` (from the start) | When the flow engine starts. Undo, and what has been copied in an open page, still find them until then |
  | `atOnce` | As soon as no flow graph has them. Undo can then lead to a version that is gone, and the page says so |
  | `onDemand` | Only with the call `removeOldVersions` |

  The call can be used whatever is chosen. In the Explorer, the page of the flow engine has it as a button under Calls. The choice is under Configuration there, and also in Admin, with the [configuration of the plugin](../architecture.md#configuration-of-a-plugin).
- **A type** can be removed when no node has it. Otherwise the page says where it is used.

## Calls

| On | Call | Does |
| --- | --- | --- |
| `flow/engine` | `createScriptType` | Makes a type with its version 1, and returns its ID |
| | `removeOldVersions` | Removes the versions that no flow graph has, and returns how many |
| A script type | `addVersion` | Saves a new version. It is refused with a `basedOn` that is not the latest, unless the user has said that it is meant |
| | `updateNodes` | Gives the nodes in a list the latest version, and returns what went wrong for each flow |
| | `change`, `remove` | Changes the name, description, notes or category, and removes the type |

All of them need the [access level](access-control.md#access-levels) Change, as those of flows.
