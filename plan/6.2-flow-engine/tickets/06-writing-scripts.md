# 06: Writing scripts

**What to build:** A script is easy to begin with, and inputs and outputs are used in the same way.

**Blocked by:** None

From the owner, 2026-12-25:

- [x] The example in a new script is real code that can be edited, and not a placeholder that disappears
- [x] There are instructions for how a script is written
- [x] Inputs and outputs are written in the same way. Today it is `on("name", …)` for an input and `outputs.name` for an output. Something like `inputs.name.onChange(…)` was suggested
- [x] An example shows how to write to the log

**Decided** by the owner, 2026-12-25: every port is an object with the same few words, found by its name under what it is. What a script does is in two functions, `setup` and `cleanup`.

- [x] `setup` runs when the flow starts. Values, timers and what happens with inputs and calls are made ready there
- [x] `cleanup` runs when the flow stops
- [x] A new script begins with a template that has both, with comments and a line for the log

```ts
let lastPress = 0;

function setup() {
  // Runs each time the temperature changes.
  inputs.temperature.onChange((value) => {
    outputs.tooWarm.value = value > inputs.limit.value;
    log("It is now", value);
  });
  // Runs each time the input is set, also to the same value, such as the same button twice.
  inputs.button.onSet((value) => {
    lastPress = Date.now();
    outputs.pressed.emit(value);
  });
  // Runs when an event is linked to the call.
  calls.reset.onCall(() => {
    outputs.tooWarm.value = false;
  });
}

function cleanup() {
  outputs.tooWarm.value = false;
}
```

- Below the code is a section "How to write a script", with the ports of this script by name, and small examples that are put in the code with a click.
- The old way of writing goes away. Scripts that use it must be changed by hand, and their error says how.

**Scripts that the owner would write,** which the way of writing is tried with:

- [x] A light with a timer: inputs turn it on and off, and it turns off by itself after a time that comes from an input. It can also be used with a motion sensor
- [x] A light for each room, linked to those of the rooms beside it: motion in one room turns its light on, and dims up the lights in the rooms next to it
