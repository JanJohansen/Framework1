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

#### 8.5 Policies that follow the type of value

The owner finds, 2026-12-26, that a policy should follow from the type of the port, and that it must be clearer who assigns it and by which rules.

**How it is today.** How entries are compacted already follows from the type: a number becomes an average with the lowest and the highest, a boolean or a choice becomes how long it had each value, an event becomes a count, and a text is only kept or deleted. The policy only says for how long. But a policy is chosen by name, so `Log` can be chosen for a number. The developer of a plugin suggests one for each output, and an administrator can choose another for a type, an object or an output.

**The proposal.** Two questions that are mixed today are divided. *Is it recorded?* is decided by the plugin, and then by an administrator. *How long is it kept?* follows from the type of value.

| Question | Suggested answer |
| --- | --- |
| Which standard policies are there? | One for each type of value: Numbers, Booleans and choices, Events, and Texts and everything else. Events are together with texts today. They can be counted, so they could be kept for a year, and then as a count for each day until five years |
| What does a plugin say? | Only that an output is worth recording, `recording: true`. F1 finds the policy from the type. A plugin can no longer name a policy |
| What does an administrator choose? | Recorded or not recorded, for a type, an object or an output, where the most specific choice counts. The ages are changed in the policy, for everything with that type of value |
| What if one output is to be kept longer than others like it? | Later, with policies that an administrator adds. Each is made for a type of value, and can only be chosen where it fits |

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
| What does Home Assistant keep, how long, and how is it asked for? Can many outputs be fetched without disturbing it? | [8.4](8.4-history-from-home-assistant/spec.md), history from Home Assistant | Its documentation, and then a trial with a few outputs |
| How does the history do on a slow disk? | F1 runs on a computer with one | Measurement |
| What do plugin processes cost on Linux, and on a slower computer? | F1 runs there | Measurement |
| Can a real ESP32 use the protocol as well as the research says? | The first small device | Trial |

What has been investigated is in the [research](../docs/research/README.md).
