# 06: Writing scripts

**What to build:** A script is easy to begin with, and inputs and outputs are used in the same way.

**Blocked by:** The answer of the owner, who will give more examples when asked, see the [questions](../../questions.md#the-second-round-of-the-flows)

From the owner, 2026-12-25:

- [ ] The example in a new script is real code that can be edited, and not a placeholder that disappears
- [ ] There are instructions for how a script is written
- [ ] Inputs and outputs are written in the same way. Today it is `on("name", …)` for an input and `outputs.name` for an output. Something like `inputs.name.onChange(…)` was suggested
- [ ] An example shows how to write to the log

**Proposed:** every port is an object with the same few words, found by its name under what it is.

```ts
// Runs each time the temperature changes.
inputs.temperature.onChange((value) => {
  outputs.tooWarm.value = value > inputs.limit.value;
  log("It is now", value);
});

// Runs each time a value comes, also when it is the same as before, such as the same button twice.
inputs.button.onValue((value) => outputs.pressed.emit(value));

// Runs when an event is linked to the call.
calls.reset.onCall(() => {
  outputs.tooWarm.value = false;
});
```

| | Read | Write | Follow |
| --- | --- | --- | --- |
| Input | `inputs.limit.value` | | `.onChange(…)`, `.onValue(…)` |
| Output that is a state | `outputs.tooWarm.value` | `outputs.tooWarm.value = true` | |
| Output that is an event | | `outputs.pressed.emit("long")` | |
| Call | | | `calls.reset.onCall(…)` |

- A new script has one input, one output and code that works with them, with comments and a line for the log.
- Below the code is a section "How to write a script", with the ports of this script by name, and small examples that are put in the code with a click.
- The old way of writing goes away. Scripts that use it must be changed by hand, and their error says how.
