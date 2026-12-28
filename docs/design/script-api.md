# Script API

What the code of a [script](flows.md#scripts) in a flow can use. The editor suggests the same, from `script-declarations.ts` in the flow plugin.

| Name | Is |
| --- | --- |
| `inputs`, `outputs`, `calls` | The ports of the node. See [scripts](flows.md#scripts) |
| `log(…)` | Writes a line in the log of the node |
| `notifications` | [Shows and ends notifications](#notifications) |
| `objects` | [Finds objects and subscribes to them](#objects-as-built). It is [proposed](#proposed-f1-in-scripts) to be replaced by `f1` |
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

## Proposed: `f1` in scripts

**Proposed 2026-12-28, and not approved or built yet.** The owner wants "subscribe" instead of "follow", and an API close to the generic one of F1.

A script gets `f1`, which is the read-only part of the [SDK](framework-sdk.md#using-the-objects-of-others) that plugins and the page use. It has the same names, arguments and results, and the addresses and queries are those of the [Core DB](core-db.md#operations).

| Call | Gives | In the SDK |
| --- | --- | --- |
| `f1.get(address)` | A whole object, or one property or port of it, once | The same |
| `f1.get(query)` | The objects that match, by their ID, once | The same |
| `f1.subscribe(address)` | A subscription with `data`, `ready`, `onChange`, `onEvent` and `cancel` | The same |
| `f1.subscribe(query, parts)` | The same for all objects that match, also later ones, with the parts that are asked for | The same |
| `f1.describe(id)` | The ports of an object with their names, value types and units | The same |
| `subscription.onObjectChange((object, before) => …)` | Each object that matches, one at a time, when it is new or has changed | **New** |
| `subscription.onObjectRemoved((object) => …)` | An object that is gone or does not match any more | **New** |
| `f1.patch`, `f1.call`, `f1.announce` | | Not in scripts, which [only read](notifications.md#scripts-that-find-objects). They are an error that says so |

```ts
function setup() {
  const devices = f1.subscribe({ type: "device" }, ["outputs"]);
  devices.onObjectChange((device) => {
    const level = device.outputs.battery?.value;
    if (level < 15) notifications.show(device.id, { title: `${device.name} has a low battery`, level: "warning" });
    if (level > 20) notifications.end(device.id);
  });
  devices.onObjectRemoved((device) => notifications.end(device.id));

  const lamp = f1.subscribe("hue/lamp-3:outputs.on.value");
  lamp.onChange((isOn) => log(isOn));
}
```

- **Why two new listeners.** In the SDK, `onChange` of a query gives all matches each time one of them changes, so a script would have to find out itself which one it was. The listeners are added to the SDK too, so that there is one API and not two.
- **What is lost against `objects`:** the names and units of ports are not a part of each object any more, but come from `f1.describe(id)`, as for every other client.
- **The panel** says "Subscribed to 23 objects", and the debug output is `_subscriptions` instead of `_follows`.
- **`objects` is removed,** since it is one day old and only the example uses it.
