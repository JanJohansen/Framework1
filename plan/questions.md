# Open questions

What is not decided yet, and what must be investigated first. A question is removed from here when it is answered. The answer goes in the [architecture](../docs/architecture.md), the [design](../docs/design/) of the part or a [decision](../docs/decisions/).

## To decide

| Question | Before | Suggested answer |
| --- | --- | --- |
| Who may set which inputs? Is a protected object marked with a tag? | Other people than the owner use F1 | A design discussion of its own |
| Can calls and streams be recorded too? | Nothing | Decide after states and events work |
| Can two clients exchange stream data directly? | Nothing | Decide when the server becomes a bottleneck |
| Which other [shared types](../docs/architecture.md#shared-types) should exist? | Nothing | Decide when there are concrete examples |

### Step 8, F1 every day

The owner decided the order 2026-12-26: the property panels, TeamSpeak 3, a history browser, and history from Home Assistant. Backup and Docker come later.

#### 8.1 The property panels

What is decided is in the [spec](8.1-property-panels/spec.md). The questions are about `property-tabs.html` on the branch `prototype/property-panels`, which has the feedback of the owner in it.

| Question | Suggested answer |
| --- | --- |
| Are sections cards with a filled heading (A), or divided by lines (B)? | **A, cards.** It separates them more clearly, which was the largest complaint |
| Do the new buttons, fields and headings apply to all of F1? | Yes. Otherwise the panels look as if they belong to another program |
| Does the column "Last day" stay? The answer of the owner stopped after these words | Yes, in the Explorer. The panel of a flow is too narrow for it, and there a click on the value opens the history |
| Which tabs does an object have? | In the Explorer: Control, Configuration (with recording), Links (with subscribers) and About (facts and user tags), and Debug when it has debug ports. In the panel: Control, Node and About, which has the rest |
| Which tabs does a script have? | Script (its code, ports and default values), Node and Log. The large window stays as it is |
| What can a plugin change, when there are no cards for inputs and outputs any more? Only the demo plugin does so today | A whole tab, a row, or the input or output in a row. The slots for the cards are removed |

#### 8.6 TeamSpeak 3

| Question | Suggested answer |
| --- | --- |
| Is it your own server, so that there can be a login for ServerQuery? | Without one, a plugin sees only what guests may see |
| What is an object: the server, each channel, each person? | The server and each channel, with how many are there and their names. People are not objects at first, since they come and go |

### Step 9, F1 on the home server

#### 8.2 Backup

| Question | Suggested answer |
| --- | --- |
| What is in a backup? | All that is in `framework1.sqlite`: flows, script types, approved clients, configuration, tags and recording policies. History is a choice of its own, since it grows large. The token in `.env` is not in it, and the page says so |
| When is it made? | Each night by itself, with the last 14 kept in a folder that can be on another disk, and with a button in Admin that downloads one |
| How is it put back? | In Admin, by an administrator, after F1 has saved a copy of how it is now. F1 then restarts |

#### 8.3 Docker

| Question | Suggested answer |
| --- | --- |
| Where is the image made? | On the server, from the repo, with Docker Compose. Nothing is published. The data is a folder outside the container |

## To investigate

| Question | Before | How |
| --- | --- | --- |
| What is done about nodes that are linked in a loop, beyond stopping one that never comes to rest? And about a script that uses up the memory? | Nothing. Put off by the owner, 2026-12-25 | Look at what happens when flows are used |
| Does the common look work in Firefox and Safari? | Somebody uses them | Trial |
| How does the history do on a slow disk? | F1 runs on a computer with one | Measurement |
| What do plugin processes cost on Linux, and on a slower computer? | F1 runs there | Measurement |
| Can a real ESP32 use the protocol as well as the research says? | The first small device | Trial |

What has been investigated is in the [research](../docs/research/README.md).
