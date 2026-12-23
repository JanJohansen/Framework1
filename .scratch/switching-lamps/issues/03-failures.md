# 03: What went wrong is shown on the lamp

**What to build:** When a request fails, the lamp says why, and the message disappears when the lamp works again. A plugin author only has to throw an error.

**Blocked by:** 02

**Status:** ready-for-agent

**Design:** [`onInput`](../../../docs/framework-sdk.md#owning-objects), [the spec](../spec.md#framework-sdk)

- [ ] An error from the function of an input becomes a text in the `error` output, with the name of the input first
- [ ] Before the function runs, the value is checked against the definition: its form, its limits and its choices. A value that does not fit gives a text such as `brightness: 150 is above the highest value, 100`, and the function is not called. A value type that the SDK does not know is passed on unchecked
- [ ] These texts are kept apart from those that the author sets, and both are sent
- [ ] Such a text is removed when a later value for the input succeeds, or when the output with the same name gets a new value
- [ ] When Home Assistant refuses a command, the lamp says so. The token never appears in the text
- [ ] The page stops showing that a request is under way when the lamp gets an error
- [ ] If F1 does not accept a request, the page shows the reason on the lamp until the next attempt
