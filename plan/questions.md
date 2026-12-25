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

The owner chose what is in it, 2026-12-25: a backup of the complete configuration, F1 in Docker on the home server, history from Home Assistant for marked ports, a history browser, a plugin for TeamSpeak 3, and first a better layout of the property panels.

#### 8.1 The property panels

| Question | Suggested answer |
| --- | --- |
| Which version of the prototype is best, or what of each? It is on the branch `prototype/property-panels`, and shows both the panel of the flow editor and the object in the Explorer | **A, one list** |
| Can an input and the output with the same name be one row? Today "Brightness" is there twice in the Explorer, and three times in the panel of a flow. In F1 they stay two ports | Yes. The row has the control, and says when the value was measured. If what was asked for differs from what is, it shows both |
| May a plugin say that a port is a setting or a measurement, so that these are under headings of their own? Home Assistant already tells which entities are settings and which are for diagnostics | Yes, as an optional word in the description of the port. Without it, a port is among the first ones |
| What is the most annoying today? | |

#### 8.2 Backup

| Question | Suggested answer |
| --- | --- |
| What is in a backup? | All that is in `framework1.sqlite`: flows, script types, approved clients, configuration, tags and recording policies. History is a choice of its own, since it grows large. The token in `.env` is not in it, and the page says so |
| When is it made? | Each night by itself, with the last 14 kept in a folder that can be on another disk, and with a button in Admin that downloads one |
| How is it put back? | In Admin, by an administrator, after F1 has saved a copy of how it is now. F1 then restarts |

#### 8.3 Docker

F1 accepts its page only from an IP address or from the name of the computer, so that a website cannot use F1 through the browser. In a container, that is the name of the container. The name of the server would therefore be refused.

| Question | Suggested answer |
| --- | --- |
| How is F1 opened: with the address of the server, its name, or a domain through a reverse proxy? | A setting with the names that F1 accepts, which works for all three |
| Where is the image made? | On the server, from the repo, with Docker Compose. Nothing is published. The data is a folder outside the container |
| Does the server have an ordinary processor (x64), or is it such as a Raspberry Pi (ARM)? | |

#### 8.6 TeamSpeak 3

| Question | Suggested answer |
| --- | --- |
| Is it your own server, so that there can be a login for ServerQuery? | Without one, a plugin sees only what guests may see |
| What is an object: the server, each channel, each person? | The server and each channel, with how many are there and their names. People are not objects at first, since they come and go |

## To investigate

| Question | Before | How |
| --- | --- | --- |
| What is done about nodes that are linked in a loop, beyond stopping one that never comes to rest? And about a script that uses up the memory? | Nothing. Put off by the owner, 2026-12-25 | Look at what happens when flows are used |
| Does the common look work in Firefox and Safari? | Somebody uses them | Trial |
| How does the history do on a slow disk? | F1 runs on a computer with one | Measurement |
| What do plugin processes cost on Linux, and on a slower computer? | F1 runs there | Measurement |
| Can a real ESP32 use the protocol as well as the research says? | The first small device | Trial |

What has been investigated is in the [research](../docs/research/README.md).
