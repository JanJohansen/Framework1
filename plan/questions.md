# Open questions

What is not decided yet, and what must be investigated first. A question is removed from here when it is answered. The answer goes in the [architecture](../docs/architecture.md), the [design](../docs/design/) of the part or a [decision](../docs/decisions/).

## To decide

| Question | Before | Suggested answer |
| --- | --- | --- |
| Does the main light or outlet of a device give its ports the names of the shared types, such as `on` and `brightness`, so that the device can have `light@1` and `switchable@1`? It changes [ADR 0008](../docs/decisions/0008-devices-are-the-objects.md) | [Ticket 12 of 5.5](5.5-the-look-of-the-ui/tickets/12-types-that-say-what-a-device-is.md), and so 5.6 and 5.4 | Yes. The ports of all other entities keep their names, and every device also has `device@1` |
| Who may set which inputs? Is a protected object marked with a tag? | Other people than the owner use F1 | A design discussion of its own |
| Whose UI is used when two plugins offer UI for the same shared type, such as `light@1`? | 5.4 | The one from the plugin that owns the object, and otherwise the first that was installed |
| Do flow edits take effect immediately or on an explicit deploy? | 6 | Explicit deploy |
| Can calls and streams be recorded too? | Nothing | Decide after states and events work |
| Can two clients exchange stream data directly? | Nothing | Decide when the server becomes a bottleneck |
| Which other [shared types](../docs/architecture.md#shared-types) should exist? | Nothing | Decide when there are concrete examples |

## To investigate

| Question | Before | How |
| --- | --- | --- |
| How is one faulty node prevented from stopping other flows? | 6 | Research, then prototype |
| Does the common look work in Firefox and Safari? | Somebody uses them | Trial |
| How does SQLite do with compaction, and on a slow disk? | Recording history | Measurement |
| What do plugin processes cost on Linux, and on a slower computer? | F1 runs there | Measurement |
| Can a real ESP32 use the protocol as well as the research says? | The first small device | Trial |

What has been investigated is in the [research](../docs/research/README.md).
