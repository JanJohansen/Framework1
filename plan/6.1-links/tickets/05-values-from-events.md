# 05: Values from events

**What to build:** An input for a state takes a value from a state output and from an event output, when the event sends a value.

**Blocked by:** The answer of the owner, see the [questions](../../questions.md#the-second-round-of-the-flows)

From the owner, 2026-12-25: this was always the intention, and the concept should be looked at again.

**What was found:** links already do this, and the same value twice counts twice. It could not be seen, because most events of the ready-made nodes carry nothing: "Became true" of a compare node does not match the input `on` of a lamp.

**Proposed:**

- [ ] "Became true" carries `true` and "Became false" carries `false`, and so do "Started" and "Ended" of a schedule. They can still start a call that needs nothing
- [ ] The events of a script carry a value unless the user chooses otherwise
- [ ] While a link is drawn from an event without a value, a state input says what to do instead
