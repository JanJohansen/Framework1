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

#### 8.6 TeamSpeak 3

The owner decided 2026-12-26:

- It is the owner's own server. The plugin tries it as a guest first, and can also use a login for ServerQuery when there is one.
- The objects are the server and each channel. People are not objects at first, since they come and go. Empty channels are objects too, and spacers, which are only lines in the list, are not.
- The outputs of the server are how many people are there, "Guests" with their names, "Channels" with the names of all channels, and "Connected", which is whether the server answers.
- The server and each channel have the events "Came" and "Left", with the name of the person.

The [trial](../docs/research/teamspeak.md#the-trial) showed that a guest is refused everything as the server is set up.

| Question | Suggested answer |
| --- | --- |
| How does the plugin get to read the server? The owner must either give the group "Guest Server Query" four rights, or make a login for ServerQuery | The rights, since the owner wants to try it as a guest first. The port for ServerQuery should then not be open to the internet, since anybody who reaches it can see who is there |
| What are the outputs of a channel? | How many people are in it, and "Guests" with their names, as on the server |
| What is recorded? | How many people are there and "Connected". Not the names |

#### 8.5 A history plugin

The owner decided 2026-12-26 that it is a plugin with two things: choosing what is recorded, with the recording policies, and browsing what has been recorded. The tab Configuration in the Explorer keeps "Recording" until then.

| Question | Suggested answer |
| --- | --- |
| What stays in the core? | The recording itself, since it must go on when a plugin has stopped. The plugin is only pages |
| What does the page for choosing show? | A list of all that is recorded, with its policy and how much room it takes, and filters as in the Explorer |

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
