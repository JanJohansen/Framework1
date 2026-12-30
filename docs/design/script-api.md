# Script API

What the code of a [script](flows.md#scripts) in a flow can use. The editor suggests the same, from `script-declarations.ts` in the flow plugin.

| Name | Is |
| --- | --- |
| `inputs`, `outputs`, `calls` | The ports of the node. See [scripts](flows.md#scripts) |
| `log(…)` | Writes a line in the log of the node |
| `notifications` | [Shows and ends notifications](#notifications) |
| `f1` | [Reads any object in F1](#f1-in-scripts), as every other client does |
| `setTimeout`, `setInterval`, `fetch` and the rest of Bun | As usual. Timers end when the flow stops |

## Notifications

| Call | Does |
| --- | --- |
| `notifications.show(key, { title, text, level, to, about, leadsTo })` | Shows a [notification](notifications.md), or changes the one with the same key |
| `notifications.show({ … })` | Shows one without a key, which stays until somebody closes it |
| `notifications.end(key)` | Ends the one with the key. Without a key, ends all that the node has with one |

## `f1` in scripts

Decided by the owner, 2026-12-28. A script gets `f1` as in the [SDK](framework-sdk.md#using-the-objects-of-others), with the same names, arguments and results. A developer then learns one concept, and uses it in plugins, on pages and in scripts, to find any type of object in any system.

These are three separate concerns:

| Concern | What | Where it belongs |
| --- | --- | --- |
| **Changes as patches** | `onChange` of a query gives only what has changed. Built | The [SDK](framework-sdk.md#onchange-of-a-query-gives-a-patch), for everyone |
| **Reading** | `f1.get`, `f1.subscribe` and `f1.describe` in every script. Built | This page |
| **Modifying** | `f1.patch`, `f1.call` and `f1.announce`, only where an administrator allows it. Not built yet | This page |

### Reading

| Call | Gives |
| --- | --- |
| `f1.get(address)` | A whole object, or one property or port of it, once |
| `f1.get(query)` | The objects that match, by their ID, once |
| `f1.subscribe(address)` | A subscription with `data`, `ready`, `onChange`, `onEvent`, `onLost` and `cancel` |
| `f1.subscribe(query, parts)` | The same for all objects that match, also later ones, with the parts that are asked for, such as `["outputs"]` |
| `f1.describe(id)` | The ports of an object with their names, value types and units |

```ts
function setup() {
  const devices = f1.subscribe({ type: "device" }, ["outputs"]);
  devices.onChange((patch) => {
    for (const id of Object.keys(patch)) {
      const device = devices.data[id];
      const level = device?.outputs.battery?.value;
      if (device && level < 15) notifications.show(id, { title: `${device.name} has a low battery`, level: "warning" });
      else notifications.end(id);
    }
  });

  const lamp = f1.subscribe("hue/lamp-3:outputs.on.value");
  lamp.onChange((isOn) => log(isOn));
}
```

- **`data` has whole objects,** and `onChange` gives only [what has changed](framework-sdk.md#onchange-of-a-query-gives-a-patch), with `null` for an object that is gone.
- **The first `onChange` comes with what there is now,** also when another script already subscribes to the same.
- **The names, value types and units of ports** come from `f1.describe(id)`, as for every other client, and are not in each object.
- **Without parts, a match has only its [basic information](core-db.md#queries-and-index-objects),** such as its name and type. Ask for as little as is needed, since the script is told each time that one of the parts changes.
- **An error in an event handler** is an error of the node, with its line. So is a subscription that F1 refuses.
- **The panel** says "Subscribed to 23 objects", since no links show it. It is also the debug output `_subscriptions` of the node.
- **Subscriptions end** when the flow stops, or with `cancel`.
- **The flow engine does the work,** in `object-reader.ts`. The thread of a flow has no connection of its own, so it asks the engine, and keeps `data` up to date with the patches.
- **`f1.patch`, `f1.call` and `f1.announce`** are an error that says that a script cannot modify objects yet.
- **`objects` is gone,** which scripts had for one day. A script that still has it gets an error that says what to write instead.

### Modifying

Not built yet. Decided: an administrator can allow a script to modify objects, and the calls that modify are kept apart from those that read. Without the permission, they are an error that says so.

Approved by the owner for now, 2026-12-28 and 2026-12-30:

- **The permission belongs to the node,** as "May modify objects" in its panel. It is off from the start, also when a flow or a script type is imported.
- **The engine checks it,** in one place that all three calls go through, and not the thread that runs the script.
- **An agent cannot give it.** When an agent changes the code of a node that has it, the node loses it until an administrator allows it again. An agent could otherwise get around [what it is kept from](mcp.md).
- **It may change what a user who is not an administrator can on the page:** inputs, and calls that are not for administrators. No configuration, no tags, and nothing is removed.
- **A new version of a script type keeps the permission of the node** when a user chooses the version, and not when an agent does.
- **An object with the tag `protected` can be modified too.** Agents therefore cannot control a node that has the permission, or anything that leads to it, since they could reach the object through it.
- **The panel lists the objects that the script has modified,** since the drawing has no links to them.
- **`f1.patch` and `f1.call` come first.** `f1.announce` needs a design of its own: whose the objects are, what their IDs are, and what happens to them when the flow stops.

The permission protects against mistakes. It is no protection against a script that wants to do harm, since a script can already [do whatever the computer lets it](flows.md), such as sending requests over the network.
