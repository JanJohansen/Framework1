# 20: The output error is shown

**What to build:** the output `error` is seen and used as any other output. The owner saw an error on an object and found no output that it came from, 2027-01-01, and wants it as a general rule for all objects.

**Blocked by:** None

**Decided by the owner, 2027-01-01:** it stays a list of texts, also when it is linked, since several things can be wrong at once.

**What was found:** every object already has the output `error`, as the [protocol](../../../docs/design/protocol.md#inputs-calls-and-errors-on-objects) says: a list of texts, which is empty when nothing is wrong. F1 sets it for a plugin that stops and a link that fails, and plugins for their own objects. The Explorer shows it only as a message, and the flow editor leaves it out on purpose. No object has to change, only what describes and shows its ports.

- [ ] The Explorer lists `error` among the outputs of every object
- [ ] A node in a flow can show it, among the ports that are hidden at first, and it can be linked, such as to a notification
- [ ] Agents and scripts see it as an output too
- [ ] The guide for plugin developers says when a plugin sets it
