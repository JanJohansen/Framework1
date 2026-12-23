# Framework SDK design, first part

Status: mostly agreed, 2026-12-23. What is still open is marked **Open**. Nothing here is implemented.

The framework SDK, `@f1/sdk`, is what every plugin and page uses to talk to F1. This first part covers connecting, defining types, owning objects and subscribing. Templates, slots and the property editor come before step 5.

It hides the [protocol](protocol.md): messages, request numbers, reconnecting, sharing of subscriptions, and what to send when nobody is listening. An author works with objects and values.

| Import | Contains | Used by |
| --- | --- | --- |
| `@f1/sdk` | Everything below, without Vue, and the [shared types](architecture.md#shared-types) | Plugin servers, pages and other programs |
| `@f1/sdk/vue` | One helper that shows F1's data in Vue components. **Open**, see [In Vue](#in-vue) | Vue components |
| `@f1/test-hub` | A hub for tests | Tests only |

## Connecting

```ts
import { connect } from "@f1/sdk";

const f1 = await connect();
```

- **A plugin that F1 has started needs no arguments.** F1 gives the process its address, name and secret.
- **A page needs none either.** The address is where the page came from. The first time, it makes a name such as `browser-7f3a` and a secret, and the browser keeps both.
- Any other program gives `{ url, name, description, secret }`.
- `connect` is finished when F1 has approved the client. Until then, `onWaiting: (code) => ...` gives the code to show to the user.
- **If the connection is lost, the SDK connects again**, announces the objects and renews the subscriptions. The author does nothing. `f1.connection` is `connecting`, `waiting` or `connected`, and `f1.onConnection` tells about changes.

## Defining types

```ts
export const heatPump = defineType({
  name: "acme.heat-pump@1",
  description: "A heat pump from Acme",
  outputs: {
    power: { portType: "state", valueType: { type: "number@1", unit: "W" }, description: "Power used right now" },
  },
});
```

`defineType` only returns the definition, which is plain data in the form described in [Ports](architecture.md#ports). TypeScript knows the ports and their values from it, so nothing is written twice. The SDK sends a type to F1 the first time an object uses it. `defineValueType` does the same for a value type. The shared types are ready to import: `import { light, switchable } from "@f1/sdk"`.

## Owning objects

```ts
const lamp = f1.announce("light.reading_lamp", {
  type: [dimmableLight, light, switchable],
  name: "Reading lamp",
  tags: { room: ["Living room"] },
  outputs: { on: { value: true }, brightness: { value: 50 } },
});

lamp.patch({ outputs: { on: { value: false } } });
lamp.remove();
```

- **`announce` replaces `f1.set` for authors.** It sends the message `set`, and returns a handle to the object. The SDK remembers the object, so that it can be announced again.
- The ID is written without the client's name, since an owner can only announce its own.
- A wrong output, value or choice is an error in the editor, also when the object has several types.

What others ask of the object is answered by functions given to `announce`:

```ts
const lamp = f1.announce("lamp-3", {
  type: [hueLamp],
  onInput: { on: (value) => bridge.switch(3, value) },
  onCall: { blink: async ({ times }) => bridge.blink(3, times) },
  onConfig: (config) => bridge.setTransition(3, config.transition),
});
```

- `onInput` gets the value that someone has asked for. If it throws an error, the text goes into the object's `error` output.
- `onCall` returns the result. If it throws an error, the caller gets `failed` with the text.
- `lamp.config` holds the configuration, with default values filled in. `onConfig` is called when it changes.
- `f1.plugin` is the handle of the plugin's own object, with its `config`.

### Events and on-demand values

```ts
script.emit("log", "Started");
```

**The author always sends, and the SDK decides whether it leaves the process.** An event that nobody subscribes to is dropped at once. For an on-demand state, the SDK keeps the latest value and sends it when someone subscribes.

If it costs something to produce the data, the owner can wait until it is needed:

```ts
whileNeeded: {
  power: () => {
    const timer = setInterval(measure, 100);
    return () => clearInterval(timer);
  },
}
```

The function runs when the first subscriber comes, and the one it returns when the last has gone.

## Using the objects of others

```ts
const lamps = f1.subscribe({ type: switchable }, ["outputs.on"]);
lamps.data["home-assistant/light.reading_lamp"]?.outputs.on?.value;
lamps.onChange((data) => ...);
lamps.cancel();

const log = f1.subscribe("flow/script-1:outputs.log");
log.onEvent((event) => console.log(event.data));

f1.patch("hue/lamp-3", { inputs: { on: { value: true } } });
await f1.call("hue/lamp-3:calls.blink", { times: 3 });
```

- `subscribe` takes an address or a query. Two that ask for the same thing share one subscription to the hub.
- `data` is always the latest, and `await lamps.ready` waits for the first.
- With a type definition instead of a name, TypeScript knows the values.
- `get`, `patch` and `call` work as in the [Core DB design](core-db.md#operations). An error is thrown as an `F1Error` with the `code` from the protocol.

### In Vue

**Open: where the helper for Vue belongs.** A component imports Vue itself in the normal way, and the SDK does not hand it over. The question is only about `useSubscription`:

```vue
<script setup lang="ts">
import { computed } from "vue";
import { switchable } from "@f1/sdk";
import { useSubscription } from "@f1/sdk/vue";

const lamps = useSubscription({ type: switchable }, ["outputs.on"]);
const numberOn = computed(() => Object.values(lamps).filter((lamp) => lamp.outputs.on?.value).length);
</script>

<template>
  <li v-for="lamp in lamps" :key="lamp.id">{{ lamp.name }}: {{ lamp.outputs.on?.value ? "on" : "off" }}</li>
</template>
```

`useSubscription` returns the data as a reactive object, and cancels when the component is removed. Without it, every component would have to do both itself. Its code uses Vue. If it were in `@f1/sdk`, every plugin server would have to load Vue too, although it shows nothing. Proposed: an import of its own.

## Test hub

```ts
import { startTestHub } from "@f1/test-hub";

const hub = await startTestHub();
const plugin = await hub.connect("flow");
const browser = await hub.connect("browser-1");
await hub.stop();
```

**The test hub is the real hub and Core DB**, started inside the test with everything in memory and every client approved. A small hub of its own inside the SDK was considered. It would have to do nearly everything the real one does, such as queries, fan-out and offline objects, and a test could pass with it and fail in F1.

- It is a package of its own, so that the SDK does not depend on the core. A plugin has it only as a development dependency.
- Clients connect over a real WebSocket on the same computer, so the protocol is tested too.
- `hub.subscriptions(address)` tells how many clients subscribe and whether the owner has been asked. This is what the [log example](architecture.md#subscriptions-and-fan-out) checks.

## Checked so far

A sketch of the types was compiled with TypeScript 7.1. It understood objects with several types, units, choices, inputs, calls, configuration and queries, and refused wrong values, unknown outputs and misspelled choices.
