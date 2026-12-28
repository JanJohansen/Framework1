# Script API

What the code of a [script](flows.md#scripts) in a flow can use. The editor suggests the same, from `script-declarations.ts` in the flow plugin.

| Name | Is |
| --- | --- |
| `inputs`, `outputs`, `calls` | The ports of the node. See [scripts](flows.md#scripts) |
| `log(…)` | Writes a line in the log of the node |
| `notifications` | [Shows and ends notifications](#notifications) |
| `objects` | [Finds objects and subscribes to them](#objects-as-built). It is to be replaced by [`f1`](#agreed-f1-in-scripts) |
| `setTimeout`, `setInterval`, `fetch` and the rest of Bun | As usual. Timers end when the flow stops |

## Notifications

| Call | Does |
| --- | --- |
| `notifications.show(key, { title, text, level, to, about, leadsTo })` | Shows a [notification](notifications.md), or changes the one with the same key |
| `notifications.show({ … })` | Shows one without a key, which stays until somebody closes it |
| `notifications.end(key)` | Ends the one with the key. Without a key, ends all that the node has with one |

## Objects, as built

| Call | Does |
| --- | --- |
| `objects.find(query)` | Gives the objects that match right now |
| `objects.follow(query, onChange, onGone)` | Subscribes to the objects that match |
| `objects.followValue(address, onValue)` | Subscribes to one property or port |

The details are in [notifications](notifications.md#scripts-that-find-objects).

## Agreed: `f1` in scripts

**Decided by the owner, 2026-12-28, and not built yet.** A script gets `f1` as in the [SDK](framework-sdk.md#using-the-objects-of-others), with the same names, arguments and results. A developer then learns one concept, and uses it in plugins, on pages and in scripts, to find any type of object in any system.

These are three separate concerns:

| Concern | What | Where it belongs |
| --- | --- | --- |
| **Changes as patches** | `onChange` of a query gives only what has changed | The [SDK](framework-sdk.md#agreed-onchange-of-a-query-gives-a-patch), for everyone |
| **Reading** | `f1.get`, `f1.subscribe` and `f1.describe` in every script | This page |
| **Modifying** | `f1.patch`, `f1.call` and `f1.announce`, only where an administrator allows it | This page |

### Reading

| Call | Gives |
| --- | --- |
| `f1.get(address)` | A whole object, or one property or port of it, once |
| `f1.get(query)` | The objects that match, by their ID, once |
| `f1.subscribe(address)` | A subscription with `data`, `ready`, `onChange`, `onEvent`, `onLost` and `cancel` |
| `f1.subscribe(query, parts)` | The same for all objects that match, also later ones, with the parts that are asked for |
| `f1.describe(id)` | The ports of an object with their names, value types and units |

```ts
function setup() {
  const devices = f1.subscribe({ type: "device" }, ["outputs"]);
  devices.onChange((patch) => {
    for (const id of Object.keys(patch)) {
      const device = devices.data[id];
      const level = device?.outputs.battery?.value;
      if (level < 15) notifications.show(id, { title: `${device.name} has a low battery`, level: "warning" });
      else notifications.end(id);
    }
  });

  const lamp = f1.subscribe("hue/lamp-3:outputs.on.value");
  lamp.onChange((isOn) => log(isOn));
}
```

- **`objects` is removed,** since it is one day old and only the example uses it.
- **The names and units of ports** are not a part of each object any more, but come from `f1.describe(id)`, as for every other client.
- **The panel** says "Subscribed to 23 objects", and the debug output is `_subscriptions` instead of `_follows`.
- **Subscriptions end** when the flow stops.

### Modifying

Decided: an administrator can allow a script to modify objects, and the calls that modify are kept apart from those that read. Without the permission, they are an error that says so.

Proposed, and to be approved before it is built:

- **The permission belongs to the node,** as "May modify objects" in its panel. It is off from the start, also when a flow or a script type is imported.
- **The engine checks it,** in one place that all three calls go through, and not the thread that runs the script.
- **An agent cannot give it.** When an agent changes the code of a node that has it, the node loses it until an administrator allows it again. An agent could otherwise get around [what it is kept from](agents.md).
- **The panel lists the objects that the script has modified,** since the drawing has no links to them.
- **`f1.patch` and `f1.call` come first.** `f1.announce` needs a design of its own: whose the objects are, what their IDs are, and what happens to them when the flow stops.

The permission protects against mistakes. It is no protection against a script that wants to do harm, since a script can already [do whatever the computer lets it](flows.md), such as sending requests over the network.
