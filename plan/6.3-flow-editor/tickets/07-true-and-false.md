# 07: True and false

**What to build:** A value that is yes or no is `true` or `false` everywhere, on the page and in the code.

**Blocked by:** The answer of the owner, see the [questions](../../questions.md#the-second-round-of-the-flows)

From the owner, 2026-12-25:

- [ ] The input and output `on` of a lamp show true or false
- [ ] The same words are used on the page and in the code
- [ ] Perhaps both on/off and true/false, which can be linked to each other

**What was found:** in the code there is only `boolean@1`, with `true` and `false`, so all such ports can be linked already. The Explorer shows true and false. Only the flow editor writes "on" and "off": beside the ports, in the choice "On or off" for a type, in "all are on", and in the reasons why two ports do not match.

**Proposed:**

- One value type, shown as `true` and `false` everywhere. Its name on the page is "True or false".
- "On" stays as the name of a port, and "Turn on" as that of a call, since they say what it is about: `on` is `true`.
- Later, a port can say what its two values mean, such as "true (open)" for a door. It is still the same type.
