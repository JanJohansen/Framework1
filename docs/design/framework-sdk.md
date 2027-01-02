# Framework SDK design, first part

Approved by the project owner, 2026-12-23.

The framework SDK, `@f1/sdk`, is what every plugin and page uses to talk to F1. This first part covers connecting, defining types, owning objects and subscribing. [Templates](#templates) were added with the [main frame](../../plan/5.1-main-frame-and-admin/spec.md).

It hides the [protocol](protocol.md): messages, request numbers, reconnecting, sharing of subscriptions, and what to send when nobody is listening. An author works with objects and values.

| Import | Contains | Used by |
| --- | --- | --- |
| `@f1/sdk` | Everything below, without Vue, and the few [shared types](../architecture.md#shared-types) that F1 itself gives a meaning | Plugin servers, pages and other programs |
| `@f1/sdk/vue` | `useF1`, which gives a component the same interface with [reactive data](#in-vue), and the [templates](#templates) | Vue components |
| `@f1/test-hub` | A hub for tests | Tests only |

## Connecting

```ts
import { connect } from "@f1/sdk";

const f1 = await connect();
```

- **A plugin that F1 has started needs no arguments.** F1 gives the process its address, name and secret, in the environment variables `F1_ADDRESS`, `F1_NAME` and `F1_SECRET`.
- **It also has a folder for files of its own,** whose path is in `F1_FILES_FOLDER`. It is `plugin-files/<name>` in the data folder, and is there before the plugin starts. The files stay when the plugin is removed, unless the administrator chooses to forget what it has saved.
- **`f1.name`** is what F1 knows the client as. The object that F1 has for it is `client/<name>`.
- **A page needs none either.** The address is where the page came from. The first time, it makes a name such as `browser-7f3a` and a secret, and the browser keeps both. If the browser refuses to save them, the page works, but is a new client each time it is loaded. They belong to the address, so a browser that opens the page as both `localhost` and `192.168.1.20` is two clients.
- Any other program gives `{ url, name, description, secret }`. What is left out is filled in as above, if possible.
- `connect` is finished when F1 has approved the client. Until then, `onWaiting: (code, enterAdministratorCode) => ...` gives the code to show to the user. A page calls the second argument with the [administrator code](protocol.md#who-may-connect) when the user has entered it. It returns a promise that fails with `not-allowed` if the code is not valid, and the user can then try another. Without `onWaiting`, the code is written to the console. A client that has been [disabled](protocol.md#disabling-a-client-and-revoking-its-approval) waits too, and `onWaiting` then gets `true` as its third argument, `isDisabled`. One that has been [refused](protocol.md#refusing-a-client) gets `true` as the fourth, `isRefused`. It is called each time the reason has changed.
- **If the connection is lost or [goes silent](protocol.md#when-a-client-fails), the SDK connects again**, announces the objects and renews the subscriptions. The author does nothing. It tries at once, then after 1, 2 and 4 seconds, and then every 5 seconds.
  - **In the meantime**, subscriptions keep their data, and new ones wait. `get` and `patch` fail with `offline`. What is changed with the handle of an object is sent when the connection is back, also that it has been removed. Up to 1,000 values and events are [kept with their time](protocol.md#when-a-connection-is-lost), and are in the [history](core-db.md#history) afterwards.
  - **`f1.connection`** is `connecting`, `waiting`, `connected` or `closed`, and `f1.onConnection` tells about changes. `useF1` makes it reactive.
  - **`closed` is for good:** the program has called `close`, another connection with the same name [has taken over](protocol.md#several-connections-with-one-name), or F1 refuses the client. `f1.onError` tells why.
  - This is for a connection that has been made once. If the first attempt fails, or the connection is lost before the client is approved, `connect` fails.

- If F1 refuses the client or cannot be reached, `connect` fails with an `F1Error`. The code is `offline` when there is no contact, `not-allowed` when [another client has the name](protocol.md#who-may-connect), and `invalid` when the client or the address is refused for another reason.
- `f1.close()` ends the connection.

## Tags

Any object can have any tags, and a plugin that lists objects knows none of them by name. These functions of `@f1/sdk` give every list the same filters:

- **`tagsOf(object)`** are its tags as people use them: what an administrator has given counts instead of the owner's tag with the same name. `tagValues(object, tag)` are the values of one.
- **`tagFilters(objects, { first, all })`** are the tags that objects can be filtered and grouped by, each with a title and its values. Those are the tags with at most 10 values, or at most 50 when two objects share each on average, and none that lead to other objects.
- **`appFrom(f1).groupBy`** is the tag that comes first, such as `room`. Lists are grouped by it at first and show its values below the names. An app can be without one, and the type is then shown.

`appFrom(f1)` also has the `title`, the `shortTitle` and the `icon` of the [app](framework-and-apps.md#an-app), as the object `f1/app` has them. Use the title where a text would otherwise say Framework1. The page has them before it shows anything of a plugin.

## Defining types

```ts
export const heatPump = defineType({
  name: "acme.heat-pump@1",
  names: { one: "Heat pump", several: "Heat pumps" },
  description: "A heat pump from Acme",
  outputs: {
    power: { portType: "state", valueType: { type: "number@1", unit: "W" }, description: "Power used right now" },
  },
});
```

`defineType` only returns the definition, which is plain data in the form described in [Ports](../architecture.md#ports). TypeScript knows the ports and their values from it, so nothing is written twice. The SDK sends a type to F1 the first time an object uses it. `defineValueType` does the same for a value type. The [shared types](../architecture.md#shared-types) are ready to import: those of a home with `import { light, switchable } from "@home/sdk"`.

```ts
export const temperature = defineValueType({ name: "climate.temperature@1", valueType: { type: "number@1", unit: "°C" } });

outputs: { inside: { portType: "state", valueType: temperature } }
```

- **`names` is what people call one object of the type, and several.** Every page gets them with `typeNamesFrom(f1)`, which makes a name from the ID for a type without one. They are saved in the definition of the type, and can be changed without a new version.
- **A port can have a definition as its `valueType`**, so that TypeScript knows the values. In what is sent to F1, there is only the name.
- **An event without a `valueType` carries no data.** Every other port must have one.
- **A type can also be given by its name alone**, `type: ["acme.heat-pump@1"]`. TypeScript then accepts any output, but still checks those of the other types.

## Streams

Sound, video and files go through [streams](protocol.md#streams), which have a connection of their own.

```ts
f1.announce("microphone", {
  type: microphone,
  onStreamOutput: {
    audio: (stream) => {
      const stopRecording = record((sound) => stream.send(sound));
      stream.onClosed(stopRecording);
    },
  },
});

const heard = await f1.receiveStream("sound/microphone:outputs.audio", [{ audio: "pcm-s16", sampleRate: 16000, channels: 1 }]);
heard.onPiece(({ data, isEnd }) => { ... });
```

- **`onStreamOutput` and `onStreamInput` of `announce`** have a function for each stream port. It runs when somebody receives from the output or sends to the input, and gets the stream, with its `format`. One stream serves everybody that receives the same format.
- **`f1.receiveStream(address, formats)` and `f1.sendStream(address, formats)`** open a stream of another object. They fail with `no-format` when the two have nothing in common, and `sendStream` with `busy` when somebody else sends to it.
- **`severalSenders: true` in the definition of a stream input** lets [several send to it at once](protocol.md#a-stream-input-with-several-senders). Its function in `onStreamInput` then runs once for each sender, with a stream of its own, and `onClosed` of that stream tells when that sender has ended.
- **`send(data, { ts, canStart, isStartData, isEnd })`** sends a piece. Without the marks, it was recorded now, and a receiver can begin with it.
- **`onPiece`** gets each piece, also those that came before it was called. **`onClosed`** tells that the stream has ended, whoever ended it, and `close` ends it.
- **A stream belongs to its scope,** so one that a component has opened ends with the component. It is not opened again by itself when its object has been away, except on a link.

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
  - **The object has the inputs that it has a function for.** `lamp.patch({ inputs: { on: null } })` removes one that cannot be used right now, `{ on: {} }` returns it, and `{ on: { value: true } }` corrects it.
  - **`announce` can say the same from the start**, in `inputs`. A lamp that has no contact yet is announced with `inputs: { on: null }`.
  - **When nobody knows what an input accepts**, because its type is only a name, the function must say what it expects: `(value: unknown) => ...`.
  - **The value is checked first** against the definition: its form, its limits and its choices, but not the step of a number. One that does not fit gives an error such as `brightness: 150 is above the highest value, 100`, and the function is not called.
  - **It can return a promise.** The SDK runs one at a time for each input. If more values arrive in the meantime, it continues with the latest and skips the rest.
  - **The text about an error is removed** when a later value for the input succeeds, when the output with the same name gets a new value, or when the input is removed. It is kept apart from the texts that the author sets.
- `onCall` returns the result. If it throws an error, the caller gets `failed` with the text.
  - **The object has the calls that it has a function for**, as with inputs, and shows them in `calls`. `lamp.patch({ calls: { blink: null } })` removes one that cannot be made right now, and `{ blink: {} }` returns it.
  - **Every error is `failed` for the caller**, also an `F1Error` from something else that the function has used. Such an error does not mean that nothing has happened.
  - **The arguments are checked first** against the definition. If they do not fit, the caller gets `invalid` with a text such as `times: 11 is above the highest value, 10`, and the function is not called. An argument that the definition does not have is refused too.
  - **When nobody knows the arguments**, because nothing describes the call, the function must say what it expects: `({ times }: { times: number }) => ...`. Nothing is checked then.
  - **Calls do not wait for each other**, and none is skipped, unlike the values of an input.
  - **The second argument says who asks:** `open: (given, { from }) => ...`, with the name of the client, which F1 has checked. An owner can refuse some with it. For a call that a link has made, it is the owner of the link.
- `onConfig` gets the whole configuration, with the defaults filled in and the text of secret fields: once when F1 has got the object, and each time it has changed. It is not called while a value does not fit its description, which can happen when the description has changed since it was set. The errors of the object then say so. When the function fails, its text is in the errors too, without the secret texts.
  - **It is described with `config`** in the type or in the definition of the object: `config: { transition: { valueType: "number@1", default: 1 } }`. A field can also have a `name`, a `description` and `secret: true`. The default must fit the value type, and the editor checks it. A secret field cannot have one, since everybody can read a description.
  - **A field without a default is missing** until an administrator has set it, and TypeScript knows that.
  - **If it throws an error**, the text is in the `error` output as `Configuration: ...`, until a later configuration succeeds. It can return a promise, and then the latest configuration waits for it.
  - `lamp.config` holds what F1 last told, and is empty until then.
- `f1.plugin` is the handle of the [plugin's own object](protocol.md#inputs-calls-and-errors-on-objects). It has no configuration yet. The plugin sets the outputs there with `f1.plugin.patch({ outputs: { error: { value: ["No answer from 10.0.0.5"] } } })`, and they are sent again after a lost connection.

### Telling what was before

An owner that knows what its outputs were before F1 recorded them says so with `onHistory`:

```ts
f1.announce("meter", {
  type: [meter],
  outputs: { used: { value: 812 } },
  onHistory: async (output, { from, to }) => {
    const end = Math.min(to, from + day);
    const readings = await archive.read(output, from, end);
    return { entries: readings.map(({ time, reading }) => ({ ts: time, value: reading })), to: end };
  },
});
```

- **F1 calls it by itself,** only for outputs that are recorded, about one output and one time after another. It uses [only what it does not know](core-db.md#backfill).
- **The answer can stop before `to`** and say so with a `to` of its own. F1 then asks about the rest. That is how an owner takes a little at a time.
- **What an entry is,** and how to say that something is not known, is in [the message](protocol.md#backfill).
- **If there is nothing to know of the output,** throw an `F1Error` with the code `not-found`. After any other error, F1 asks again a minute later, and its text is seen under Retention in the History plugin.

### Events and on-demand values

```ts
script.emit("log", "Started");
```

**The author always sends, and the SDK decides whether it leaves the process.** An event that nobody subscribes to is dropped at once. For an on-demand state, the SDK keeps the latest value and sends it when someone subscribes.

`emitAt(ts, "pressed")` sends an event that the owner was told about later, such as a button that was pressed while the connection to it was lost. `ts` is when it happened.

If it costs something to produce the data, the owner can wait until it is needed:

```ts
whileNeeded: {
  power: () => {
    const timer = setInterval(measure, 100);
    return () => clearInterval(timer);
  },
}
```

The function runs when the first subscriber comes, and the one it returns when the last has gone. It can use the handle that `announce` returns, but then needs braces: `() => { lamp.emit("pressed"); }`. Without them, TypeScript cannot work out the type of the handle.

- It is only for events and on-demand states, since other states are always sent.
- It also stops when the object is removed and when the connection ends. If the object is announced again while the output is needed, the old function is stopped and the new one is started.
- If it throws an error, the error is written to the console, and the subscription goes on.

## Using the objects of others

```ts
const lamps = f1.subscribe({ type: switchable }, ["outputs.on"]);
lamps.data["home-assistant/light.reading_lamp"]?.outputs.on?.value;
lamps.onChange((patch) => ...);
lamps.cancel();

const log = f1.subscribe("flow/script-1:outputs.log");
log.onEvent((event) => console.log(event.data));
log.onLost((count) => console.log(`${count} lines are missing`));

f1.patch("hue/lamp-3", { inputs: { on: { value: true } } });
await f1.call("hue/lamp-3:calls.blink", { times: 3 });
```

- `subscribe` takes an address or a query. Two that ask for the same thing share one subscription to the hub.
- `data` is always the latest, and `await lamps.ready` waits for the first.
- **A query can have a list of parts**, such as `["outputs.on", "description"]`, which the subscriber gets for every match. With `"inputs.on"` or `"calls"`, a page knows whether to show a button. Without a list, a match has only its [basic information](core-db.md#queries-and-index-objects). `data` of a query is empty until the first answer, and never `undefined`.
- **A match is shown when all its parts have arrived.** A value on its way is therefore not mistaken for one that is missing.
- `get` takes a query too, but no parts.
- **`{ online: [true, false] }` finds every object.** A query must have a condition, and this one always fits.
- With a type definition instead of a name, TypeScript knows the values. If a query lists several types, it knows a value only when all of them have that output.
- **A call without a result gives `null`.** The argument `f1Timeout` is the longest time to wait, in milliseconds.
- `get`, `patch` and `call` work as in the [Core DB design](core-db.md#operations). An error is thrown as an `F1Error` with the `code` from the protocol.
- **Errors that nobody waits for go to `f1.onError((error, { about, address }) => ...)`**, such as an announced object that is refused. `announce`, and `patch` and `remove` on its handle, return nothing to wait for. A subscription that is refused is told there too, unless the author waits for `ready`. Without a listener, these errors are written to the console.
- `onChange` is also called when the first data arrives, and with `undefined` when the object is gone. An event handler that throws does not stop the others, and its error is written to the console.
- If another part of the program already subscribes to the same address, `data` is there at once, and `onChange` is first called for the next change. Read `data` first, and then set the event handler.
- `onEvent` gets `{ data, ts, from }`: what the event carries, when it happened, and the name of the client that sent it.
- `onLost` gets the number of events that were dropped because the program [read too slowly](protocol.md#when-a-client-reads-too-slowly). They are missing just before the next event. Without an event handler, a warning is written to the console. States need nothing like it, since the latest value always arrives.
- After `cancel`, `data` keeps the last value it had.

### `onChange` of a query gives a patch

Decided by the owner, 2026-12-28. The patch has only what has changed, in the same format as every other [patch](core-db.md#operations).

```ts
lamps.onChange((patch) => ...);
// { "hue/lamp-3": { outputs: { on: { value: true, ts: 1798416000000 } } },   changed: only what is different
//   "hue/lamp-7": { id: "hue/lamp-7", name: "Desk", ... },                    new: all of it
//   "hue/lamp-9": null }                                                     removed, or does not match any more
```

- **`lamps.data` still has all matches,** and is updated before the handlers are called. `lamps.data["hue/lamp-3"]` is therefore the whole lamp, and most programs never apply a patch themselves.
- **The first call** has all matches, since everything is new then. It is `{}` when nothing matches.
- **Changes that arrive together** are one patch.
- **In Vue,** `data` stays reactive and complete, so a template needs no change.
- **A subscription to one address** gives the new value, such as `true` for `hue/lamp-3:outputs.on.value`.
- **`patchInPlace(objects, patch)`** applies the patch to objects that the program keeps in a place of its own. It changes the objects themselves and only where the patch has something, so when they are reactive in Vue, only what shows that is drawn again. `applyPatch(objects, patch)` gives a changed copy instead, and leaves the objects as they were.

### Event handlers

Decided by the owner, 2026-12-28: `onChange` is only called when a value has changed. The name for the function that is given is proposed.

- **The function that is given to `onChange`, `onEvent` and `onLost` is an event handler:** it is called each time that something happens, until the subscription ends. An event handler is one type of callback, which is any function that is given to other code to be called. The documents say "event handler", since that says when it is called.
- **A value that is set to what it already is, is no change.** `onChange` of `hue/lamp-3:outputs.on.value` is then not called. The time of the output is another one, though, so `onChange` of `hue/lamp-3:outputs.on` is called each time the owner sets it.
- **The inputs of a script have both** `onChange` and `onSet`, which is called each time. A subscription has no `onSet`, as the owner decided 2026-12-30, since F1 would have to send messages about values that have not changed.

### History

```ts
const { entries } = await f1.get("hue/sensor-1:outputs.temperature", { history: { from: new Date("2026-03-01"), maxEntries: 500 } });

const log = f1.subscribe("flow/script-1:outputs.log", { history: { entries: 100 } });
log.onChange(({ entries }) => ...);
```

- After compacted entries comes one with what the state is now, since a compacted entry only says how it was on average.
- What an entry is, and what can be asked for, is in the [Core DB design](core-db.md#asking-for-history).
- **`data.entries` has the earlier entries and then each new one,** also what happened while the connection was lost. Entries that have become too old for what was asked for are left out again.
- An output that is not recorded has only what happens from now on.
- `spansOf`, `linesOf`, `unknownIn` and `statisticsOf` turn the entries into what a graph draws: how long each value lasted, and when nothing is known.
- An author suggests how an output is recorded with `recording` in its definition.

### What an object has

```ts
const { outputs, inputs, calls, outgoingCalls, config } = await f1.describe("home-assistant/sensor.outside");
```

`describe` puts together what the object's types and its own [`definition`](../architecture.md#definitions-on-objects) say. The look of a node, the property editor and the Explorer all use it.

- An object that does not exist gives `not-found`. A type that is missing is left out, since the rest is still useful.
- For the object of a type, such as `type/lamp@1`, it describes the type object itself, which has no ports.

### Notifications

```ts
const doors = notificationsFrom(f1, "doors", { name: "Doors", description: "Notifications about doors that are open" });
await doors.show({ key: "front", title: "The front door is open", level: "warning", to: ["role:everybody"] });
await doors.end("front");
```

`notificationsFrom` announces a [source](notifications.md#sources), where an administrator can disable it. `show` gives the ID of the notification, or `null` when nobody is to see it. Without a key, it is about something that has happened, and stays until somebody closes it. `end` without a key ends everything that goes on, and `remove` does that and removes the source.

## Sharing subscriptions

**From the project owner.** There is one client for the whole page and a small one, a **scope**, for each component. The scope is a universal concept and not a part of Vue: every subscription belongs to one, and it decides how long the subscription lives ([ADR 0006](../decisions/0006-scopes-end-subscriptions.md)).

```
 Component   Component   Component of a plugin      Vue
     |           |           |
   scope       scope       scope                    one for each component
     +-----------+-----------+
                 |
            connection                              one for the page: counts users,
                 |                                  keeps the latest values
                hub
```

| | The connection | A scope |
| --- | --- | --- |
| How many | One for each page or program | One for each component |
| Does | Has the WebSocket, counts who uses each address, keeps the latest value | Remembers what its component has subscribed to |
| Ends | When the page is closed | When the component is removed |

- **Both have the whole interface**: `subscribe`, `get`, `patch`, `call` and the rest. A component uses its scope and never needs the connection.
- **When a scope is closed**, its subscriptions are cancelled and its listeners removed. The connection sends `unsubscribe` when nobody else on the page uses the address.
- **What to send is decided when the running code has finished**, and not after a waiting time. When one page is replaced by another that shows the same lamps, nothing is sent. All other messages wait in the same way, so that they arrive in the order they were written.
- **A scope can be made anywhere**, with `f1.scope()`, and `scope.close()` ends it. The flow engine can give each script a scope, and no subscription is left when the script is deleted.
- **What `connect` returns is a scope too**: the outermost one, which lasts as long as the program.
- **A scope can contain others**, since it has the whole interface. Closing the scope of a flow closes those of its scripts.
- **A closed scope refuses** `subscribe`, `onError` and `scope` with an error, since nobody would end what they start. The rest still works, such as a `patch` that saves something while a component is being removed.
- **Announced objects belong to the client and not to the scope.** They stay when the scope is closed.

### In Vue

```vue
<script setup lang="ts">
import { computed } from "vue";
import { switchable } from "@home/sdk";
import { useF1 } from "@f1/sdk/vue";

const f1 = useF1();
const lamps = f1.subscribe({ type: switchable }, ["outputs.on"]);
const numberOn = computed(() => Object.values(lamps.data).filter((lamp) => lamp.outputs.on?.value).length);
</script>

<template>
  <p>{{ numberOn }} are on</p>
  <li v-for="lamp in lamps.data" :key="lamp.id">
    {{ lamp.name ?? lamp.id }}: {{ lamp.outputs.on?.value ? "on" : "off" }}
  </li>
</template>
```

**`useF1` gives the component a scope of its own.** It is the same interface as everywhere else, with two additions: `data` is reactive, so the page updates by itself, and Vue closes the scope when the component is removed. The author never cancels anything.

- **Vue's own cleanup closes the scope, not a weak reference.** A [prototype](../research/vue-subscriptions.md) showed that a weak reference noticed a closed component after 30 seconds on a quiet page. The owner would have kept sending all that time, against the rule that [cancelling happens at once](protocol.md#subscriptions).
- `useF1` must be called directly in `setup`, and says so clearly if it is not. What it returns can be used at any time after that.
- It is an import of its own, so that a plugin server does not have to load Vue.
- **The page itself makes the connection**, and gives it to its components before it is shown:

```ts
import { connect } from "@f1/sdk";
import { provideF1 } from "@f1/sdk/vue";

const app = createApp(LampList);
provideF1(app, await connect());
app.mount("#app");
```

### Templates

A [template](../architecture.md#when-one-plugin-builds-on-another) is a component with a name, a version and named slots. The SDK has a function that defines one, and the [four templates of the main frame](main-frame.md#four-templates). They are `NavigationTemplate`, `ViewTemplate`, `StatusTemplate` and `ToolTemplate`.

```ts
import { defineTemplate, provideTemplate } from "@f1/sdk/vue";

/** In the flow SDK. The types say which properties the template has, and what each slot gets. */
export const NodeTemplate = defineTemplate<{ title?: string }, { heading: { selected: boolean }; body: {} }>("flow.node@1");

/** In the page. FlowNode is an ordinary component. */
provideTemplate(app, NodeTemplate, FlowNode);
```

```vue
<!-- FlowNode.vue -->
<TemplateSlot as="header" :content="$slots.heading" :data="{ selected }">{{ title }}</TemplateSlot>
```

- **A plugin fills the slots with ordinary Vue code.** The page, or the plugin that owns the template, provides what is around them.
- **A slot can be left out, filled, or filled with nothing.** `TemplateSlot` tells the last two apart, which `<slot>` cannot, so every template must use it. What is inside it is the default. When the slot is filled with nothing, the element in `as` is gone too.
- **`isFilled($slots.right)`** tells whether a slot has any content, for something that exists only while it has, such as a panel with a button.
- **A template that nobody provides** shows a short text, and does not fail.
- **`provideTemplateInside(NodeTemplate, FlowNode)`** is for a plugin that owns a template. Call it in `setup` of the component that has the others inside it. It also keeps the styles of the two plugins apart. `useTemplateUser()` in `FlowNode` gives the name of the plugin that uses it.
- **What is about a type is registered, and not placed.** `fillTemplate(NodeTemplate, { type: lamp, title: "Lamp", component: LampNode })` says that a component shows everything with this type. The plugin gives it to the page with [`fills`](#the-ui-of-a-plugin), and the owner of the template finds all of them with `useFills(NodeTemplate)`, in the order in which the plugins were installed. The [object UI](object-ui.md) in the Explorer and the [node UI](node-ui.md) in the flow editor are made with this. `looksFor(types, owner, fills)` gives those that fit, with the one to show first.
- **`titleOfObject` is what a list calls an object:** its name, or else its ID. A browser that nobody has named is called what it says about itself, such as "Windows, Edge", since the name that it made up says nothing.
- **The controls of the common look are templates too,** such as `SwitchControl` and `TabsControl`. The [main frame](main-frame.md) lists them.
- **A plugin has [controls and texts of its own](framework-and-apps.md#controls-for-value-types)** for its value types, with `defineValueRenderer` in `valueRenderers` of its UI.
- **Helpers for a plugin that makes controls or menus of its own:** `controlFor(valueType)` tells which control fits a value type, and `standardTypeOf` what it is based on, with its limits. On a page, both also know a value type of another plugin by its name. `valueText` writes a value as its plugin does, and `ownValueText` gives only what a plugin has made of it. `colorText` and `colorValue` change between a colour as F1 has it and as a browser does. `useClosingMenu` from `@f1/sdk/vue` closes a menu when the user clicks outside it or presses Escape.
- **The plugin and the page meet through the name**, since each has its own copy of the SDK. A name without a version is refused.
- **The editor knows the slots and properties.** What it must refuse is in `framework/main-frame/test/TemplatesCheck.vue`, which `bun run check` checks.
- **A view gets [its part of the web address](#the-ui-of-a-plugin)** as a property. The address is `#/<plugin>/<rest>`, and the rest can be the ID of an object, slashes included.

### A tree of folders

Flows and saved views are organised by the user in a tree of folders. The plugin has the tree, and the SDK has everything that such trees have in common:

| From | What | For |
| --- | --- | --- |
| `@f1/sdk` | `defineTree("flow")` | The functions for a tree whose leaves are `{ flow: "flow/lights" }`, such as finding, moving and filtering |
| | `treeCalls()` | The definitions of `addFolder`, `renameFolder`, `removeFolder` and `moveInTree`. With `{ accessLevel: "change" }`, they need that [level](access-control.md#access-levels) |
| | `keepTree({ shape, saved, leaves, show })` | Keeps the tree in the plugin server, answers those calls, and refuses in words what cannot be done. The tree always has exactly the `leaves` that there are |
| `@f1/sdk/vue` | `TreeControl` | Shows the tree, or what is in it with the text in `search`, with dragging and a menu for each entry. It gets the `entries` with their names, and asks for each change through `actions` |

- **The slots of `TreeControl` are for what is special:** `mark` before the name, `badges` after it, `buttons` beside the menu, `menu` for more in the menu of an entry, and `more` for a menu above the tree.
- **Without `add` in `actions`,** there is no button for a new one. Saved views are made in Browse, and not in the tree.
- **The browser remembers which folders are closed,** for each plugin.

### The UI of a plugin

```ts
import { definePluginUi } from "@f1/sdk/vue";
import LampsNavigation from "./LampsNavigation.vue";
import LampsView from "./LampsView.vue";

export default definePluginUi({ navigation: LampsNavigation, view: LampsView });
```

The entry point of the UI exports the components that the plugin wants to place in the main frame. Each of them fills the [template](main-frame.md#four-templates) for its place. They are `navigation`, `view`, `status` and `tool`, and any of them can be left out. `fills` is a list of what the plugin shows in the templates of other plugins, such as [its own objects in the Explorer](object-ui.md).

- **A plugin with a view always has an entry.** Without `navigation`, it has the name of the plugin and its first letter.
- **`isAtBottom: true`** puts the entry at the bottom of the navigation. The others are sorted by title.
- **Who has the view** is decided by the [role of the browser](access-control.md#a-role-is-an-object). A tool or a status that is of no use without the view hides itself with `useCanOpenView`.
- **A view exists only while it is open.** What should be kept is in the web address.

```ts
const { path } = defineProps<{ path?: string }>();
const changePath = useViewPath();
changePath("hue/lamp-3");   // #/lamps/hue/lamp-3
```

- **`path` is the part of the web address that belongs to the view**, and `useViewPath` gives the function that changes it. Any text can be a path. Each change is a step for the back button, unless it is made with `{ replaces: true }`. [What belongs in it](main-frame.md#the-address-shows-the-same-view) is a rule for all of F1.
- **A tool or a view can open another view** with `useOpenView`, which gives `open(plugin, path?)`, the same function the navigation uses. The search in the top bar uses it to open the Explorer at a chosen object.
- **What is being edited is told with `tellEditing`,** such as `tellEditing(() => drafts.size > 0)`. The page [loads itself again](updating.md#open-pages) when F1 has a new version, and asks first where that would lose something. A text field that the cursor is in and an open `<dialog>` need nothing. What is kept while the view is closed belongs in the navigation entry, which is always there.

### What the browser may do

`useAccess(f1)` of `@f1/sdk/vue` has the rules of the role of the browser, and follows when they change. F1 decides in any case, so this is only for leaving out or disabling what would be refused.

```ts
const access = useAccess(f1);
const canChange = computed(() => access.allows(lamp.data, "change"));
const why = computed(() => access.whyNotUsed(lamp.data));   // The role Guest may not use it, because of the tag “protected”
```

- **Nothing is allowed until the rules are known.** `isKnown` says it, and `ready` waits for it.
- **`useAccessTo(f1, id)`** is the same for one object, such as the one that makes the others of a plugin: `useAccessTo(f1, "flow/engine").allows("change")`.
- **Ask about the object and its [access level](access-control.md#access-levels),** and never about the name of a role, since administrators define roles.

### What a plugin offers

A plugin can offer a finished part of its UI to all others, such as [an object as the Explorer shows it](explorer.md#in-other-plugins):

```ts
// In the SDK of the Explorer: only a name and the properties
export const ObjectProperties = defineTemplate<{ id: string; part?: "control" | "about"; openObject?: (id: string) => boolean }>("explorer.properties@1");

// In the UI of the Explorer
export default definePluginUi({ offers: [offerTemplate(ObjectProperties, Properties)] });
```

- **Any plugin places it as an ordinary component,** and depends only on the SDK of the other one.
- **`useIsOffered(ObjectProperties)`** tells whether somebody offers it now. That changes when the plugin is disabled or removed.
- **It is the opposite of `fills`,** where others decide what is shown in the UI of a plugin. A part that is offered has no slots.
- **Styles and errors stay inside it,** as for everything that a plugin shows in another. Of several plugins that offer the same, the one that was installed first is used.

### Tools for AI agents

`@f1/sdk/agent-tools` is for a plugin server that lets AI agents use F1. `allTools(f1)` gives the common tools and those of the plugins, each with the plugin, the name, the level, the schema of its arguments and `run(client, given)`. Run a tool with the client of the agent and never with that of the plugin, since the hub then refuses what the agent may not do. `problemWithArguments` checks what a model has written. The plugin `mcp` and the orchestrator use it.

### One connection for all plugins on a page

Each plugin's UI contains its own copy of the SDK. If each copy made a connection, two plugins that show the same lamp would cause two subscriptions. The page therefore makes the connection and `provideF1` puts it in a fixed place in the Vue app, where `useF1` of every copy finds it.

- Only plain data and functions pass between the connection and a scope. A plugin in the [fallback](../architecture.md#developing-and-deploying-plugins-separately), with its own version of Vue, can therefore use it too.
- This makes it one more thing that must stay stable between versions, like the protocol.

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
- The tests of the protocol, the hub, the Core DB and the SDK are in `framework/test-hub/test`, because only this package may use all of them.
- Clients connect over a real WebSocket on the same computer, so the protocol is tested too.
- `startTestHub` takes options: `approveAll: false` makes clients wait for approval, and `file` is a SQLite file with the saved data, which a later test hub can continue from. `times` gives shorter times than in daily use, so that a test does not wait 30 seconds for a client that hangs.
- `plugins: ["hue"]` makes the object `plugin/hue`, as if the plugin were installed. The test runs the plugin itself. With `approveAll: false`, `pluginSecret` is the secret that it connects with.
- `hub.connect` takes the options of `connect` as its second argument, and `hub.createAdministratorCode()` makes a code as the command does.
- `hub.configure(id, config)` sets the configuration of an object as an administrator does, such as the settings of a plugin. It can also be done before the plugin has announced the object.
- `hub.url` is the address, for
- `hub.subscriptions(address)` gives `{ clients, ownerAsked }`: how many clients subscribe to exactly that address, where each connection counts as one, and whether the owner has been asked for the output. This is what the [log example](../architecture.md#subscriptions-and-fan-out) checks.

## Checked so far

The types work with TypeScript 6. The examples that must be refused are in `framework/test-hub/test/types.check.ts`, and `bun run check` fails if one of them is accepted. An earlier sketch, compiled with 7.1, also covered inputs, calls, configuration and queries.
