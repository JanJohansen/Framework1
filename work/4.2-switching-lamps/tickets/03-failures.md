# 03: What went wrong is shown on the lamp

**What to build:** When a request fails, the lamp says why, and the message disappears when the lamp works again. A plugin author only has to throw an error.

**Blocked by:** 02

**Status:** done

**Design:** [`onInput`](../../../docs/framework-sdk.md#owning-objects), [the spec](../spec.md#framework-sdk)

- [x] An error from the function of an input becomes a text in the `error` output, with the name of the input first
- [x] Before the function runs, the value is checked against the definition: its form, its limits and its choices. A value that does not fit gives a text such as `brightness: 150 is above the highest value, 100`, and the function is not called. A value type that the SDK does not know is passed on unchecked
- [x] These texts are kept apart from those that the author sets, and both are sent
- [x] Such a text is removed when a later value for the input succeeds, or when the output with the same name gets a new value
- [x] When Home Assistant refuses a command, the lamp says so. The token never appears in the text
- [x] The page stops showing that a request is under way when the lamp gets an error
- [x] If F1 does not accept a request, the page shows the reason on the lamp until the next attempt

## Comments

Built 2026-12-23. The tests are `failing-inputs` in `packages/test-hub/test`, `switching` in `plugins/home-assistant/test` and `lamp-request` in `apps/web/test`.

Settled while building, and recorded in the design of the SDK:

- The text about an input also disappears when the input is removed. A lamp that has lost its contact then says only that, and has no old message when it returns.
- The step of a number is not checked. It says how a user moves between the values, and a lamp can stand between two steps.

A plugin that keeps sending the same value does not remove the text, since the value must be a new one. The timestamp of the author is left out of the output `error` on objects with inputs, because it says nothing about when an input failed.
