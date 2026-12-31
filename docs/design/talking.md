# Audio routing and agents in flows

**Proposed 2026-12-31. Nothing is implemented.** Covers audio input from any browser, audio output to any set of speakers, and agents as nodes in flows. It extends [speech](speech.md). [Decisions](#decided) and [open questions](#to-decide) are at the end.

The principle, from the owner: everything is a live object, an instance of one or more object types. An app such as Agents 1 is one composition of those objects, and a flow is another, more dynamic one. No type here is therefore made for one use case, such as a broadcast.

## Object types

| Object type | Role | Inputs and calls | Outputs | Status |
| --- | --- | --- | --- | --- |
| `speech.browser@1` | Audio device: the microphone and speaker of one browser | `speaker`: stream | `microphone`: stream, `isTalking`: state | Exists. [Rename proposed](#a-separate-audio-plugin) |
| `speech.listener@1` | Speech to text | `audio`: stream, `model`: state | `heard`: event, `isListening`: state | Exists |
| `speech.speaker@1` | Text to speech | `say`, `stop`: calls. `model`, `voice`, `style`, `language`: states | `audio`: stream, `isSpeaking`: state, `finished`: event | Exists |
| `speech.snippet@1` | Predefined text to speech | `say`, `stop`: calls | `audio`: stream, `isSpeaking`: state, `finished`: event | Exists |
| `audio.push-to-talk@1` | Multiplexer: many browser microphones to one stream, and the reply back to the same browser | `reply`: stream. `start`, `stop`: calls | `microphone`: stream, `isActive`: state, `device`: state, the ID of the active browser | **New** |
| `audio.speaker-group@1` | Fan-out: one stream to several speakers | `music`, `announcement`, `alarm`: streams | `isPlaying`: state | **New** |
| `audio.player@1` | Source: plays an audio file or a URL, such as internet radio | `play`, `stop`: calls | `audio`: stream, `isPlaying`: state, `finished`: event | **New** |
| `orchestrator.member@1` | Agent | `send`, `interrupt`, `stop` and more: calls | `definition`, `mode` and more: states | Exists. [Changes](#agents-in-flows) |

## Instances

| Object type | Instances | Created by |
| --- | --- | --- |
| `speech.browser@1` | One for each connected browser: `<client>/sound` | The page, automatically |
| `speech.listener@1`, `speech.speaker@1`, `speech.snippet@1`, `audio.player@1` | Any number | A user, in the flow editor or on the plugin's page |
| `audio.push-to-talk@1` | One for each destination, such as "Ask the house" | A user. Placed on any number of dashboards |
| `audio.speaker-group@1` | "All browsers", whose members are all instances of `speech.browser@1`, and any number of groups with configured members, such as "Upstairs" | "All browsers" by the plugin, the others by a user |
| `orchestrator.member@1` | One for each agent: `orchestrator/member-3` | A user, on the page Agents |

## Audio input: device or push-to-talk

**`speech.browser@1` is a device.** An instance is one specific browser, and a link from its `microphone` carries only what is said in that browser.

**`audio.push-to-talk@1` is a router.** It captures nothing itself. When its button is held on a dashboard, the page calls `start` with the ID of its own `speech.browser@1` instance. The router then subscribes to the `microphone` of that instance, and sends its `reply` to the `speaker` of the same instance.

Both use a button, so the difference is only what a flow links to:

| | Link to a device | Link to a push-to-talk instance |
| --- | --- | --- |
| Which browsers can talk to the flow | One | All that show the dashboard |
| Five tablets need | Five speech-to-text instances and five sets of links, since a stream input accepts one link | One of each |
| The reply is played | Where the link goes, always the same browser | In the browser that asked |

If a flow is only ever used from one browser, the device is enough and the router adds nothing. Voice activation, without a button, is number 34 in the [plan](../../plan/README.md#later). It would be another trigger for the same `start` and `stop`.

Instances in a flow:

```mermaid
flowchart LR
  K["Kitchen tablet<br>speech.browser@1"]
  H["Phone<br>speech.browser@1"]
  M["Ask the house<br>audio.push-to-talk@1"]
  L["Speech to text<br>speech.listener@1"]
  G["House agent<br>orchestrator.member@1"]
  S["Anna<br>speech.speaker@1"]
  K -. microphone .-> M
  H -. microphone .-> M
  M -- "microphone → audio" --> L
  L -- "heard → send" --> G
  G -- "answered → say" --> S
  S -- "audio → reply" --> M
  M -. "speaker of the active device" .-> K
```

Solid lines are links in the flow. Dotted lines are subscriptions that the router makes at runtime.

## Audio output: devices and groups

F1 itself is the source of a broadcast: music, notifications and alarms, triggered by any event in a flow. No button is involved. Someone's voice from a microphone is just one more source, and can be linked in the same way.

```mermaid
flowchart LR
  R["Radio<br>audio.player@1"]
  N["Notifications<br>flow.notifications@1"]
  T["Announcements<br>speech.speaker@1"]
  P["Siren sound<br>audio.player@1"]
  A["All browsers<br>audio.speaker-group@1"]
  R -- "audio → music" --> A
  N -- "warningArrived → say" --> T
  T -- "audio → announcement" --> A
  N -- "alarmArrived → play" --> P
  P -- "audio → alarm" --> A
```

**Which speakers can be targeted:**

| Target | How | Status |
| --- | --- | --- |
| One browser | Link to its `speech.browser@1` instance | Exists |
| The browser that asked | `reply` of push-to-talk | Proposed |
| All browsers | The instance "All browsers" | Proposed |
| A configured set, such as "Upstairs" | Another instance of `audio.speaker-group@1` | Proposed |
| By tag, such as every speaker with the room "Kitchen" | A group whose members are a live query | Possible later. Browsers have no room tag from the start |
| Speakers in Home Assistant, such as Sonos | As members of a group | Later, number 33 |

**Priority.** A stream input accepts one sender at a time, so an alarm would today be refused with `busy` while music plays. The group therefore has one input for each priority: `announcement` lowers the volume of `music` while it plays, and `alarm` interrupts both. `speech.browser@1` gets the same three inputs, so that a single device behaves like a group.

**Several flows with announcements** use the same text-to-speech instance, whose `say` accepts any number of links and which queues the texts.

**Constraints:**

- Browsers block audio until the user has interacted with the page. A wall tablet must be touched once after each reload.
- `speech.browser@1` exists only on pages with HTTPS or on `localhost`, since the microphone needs it. Playback does not, so such pages should have an instance with only the speaker.
- The `speaker` input is mono today. Music needs stereo.
- Browsers are not synchronized with each other. Music in adjacent rooms will be slightly out of phase.

## A separate Audio plugin

Devices, routing, groups and the player have nothing to do with speech. The proposal is a generic plugin `audio` in `plugins/` that owns them, with `speech` reduced to models, voices, speech to text and text to speech. `speech.browser@1` becomes `audio.browser@1`.

`speech.speaker@1` and `speech.listener@1` are misleading names next to real speakers. `speech.text-to-speech@1` and `speech.speech-to-text@1` say what they are. Those instances are persistent, so renaming needs a migration in both homes.

## Text to speech is independent of browsers

The owner decided that a text-to-speech model is not linked to a browser. Today "Read aloud" at an agent violates that: the model, voice, style and language are stored in each browser.

- **The configuration moves to a text-to-speech instance.** An agent refers to one, and without that a default from `speech/settings` is used.
- **The browser stores only whether playback is on.**

`TalkButton` and `ReadAloud` stay UI templates and do not become objects. Any plugin can use them already, and their result belongs only to the page that they are on.

## Agents in flows

Agents are generic objects, and are exposed to flows like any other. Linking to one is the authorization, in the same way as writing a script is.

| Change to `orchestrator.member@1` | Reason |
| --- | --- |
| `send` can be linked in a flow | It is declared `forAdministrators`, and the hub refuses every link to such a call. The check moves to who creates the link: allowed when that is an administrator or developer, which includes deploying a flow. A direct call from a guest is still refused |
| `answered`: event, the complete reply as text | Today a reply is only JSON entries of the `agent@1` instance, made for the page |
| `status`: state, free, working, waiting or stopped | It exists on the `agent@1` instance, whose ID changes with the harness |

The change to the hub is general, and holds for all calls that are declared `forAdministrators`.

**Runtime input.** The text comes from whoever uses the button, also a guest. What the agent can do with it is limited by its permission mode and its tools, which are configuration by a developer or administrator.

**One conversation.** Two users who send at the same time share the session of that agent instance.

### Tools

The agent has exactly the tools that are configured for it, and none for the home by default, as the owner decided.

- Plugins already publish tools as instances of `mcp-tools@1`, such as `flow/mcp-tools` and `dashboard/mcp-tools`. Today only external agents use them, through the MCP server.
- The agent definition, `orchestrator.agent-definition@1`, gets a list of the tools that are enabled.
- The common tools, such as `set_input` and `call`, are in the MCP plugin of Home 1 and must become available in the same way. The rules for [protected objects](mcp.md#what-is-protected) apply to these agents too.

### The agent plugins in Home 1

| What | Change |
| --- | --- |
| `orchestrator`, `pi`, `simple-harness` | They move with their SDK from `apps/orchestrator` to `plugins`, since they are generic. `apps` gets `"home"`, which declares compatibility |
| Activation | An administrator adds them in Admin. They are not approved by default in Home 1 |
| Runtime requirements | A reachable model. Pi must also be installed in the container |

Home 1 then has its own instances of the same types, in its own process. Commands of those agents run in the container of Home 1. Access to instances in another F1 app needs the gateway, number 37 in the [plan](../../plan/README.md#later).

## Decided

The owner, 2026-12-31:

- Broadcasts come from F1 (music, notifications, alarms) and are composed from generic objects. There is no push-to-talk object made for broadcasting.
- Individual browsers remain targets of their own.
- A text-to-speech model is not linked to a browser.
- The agent plugins become generic and are enabled in Home 1. Communication between F1 apps comes later, through a gateway.
- Agents are exposed to flows without a separate opt-in for each agent.
- An agent has the tools that a developer or administrator configures.
- The design is settled before implementation.

## To decide

| Question | Recommendation |
| --- | --- |
| Is `audio.push-to-talk@1` worth having, or are links to individual browsers enough? | Have it. Otherwise each tablet needs its own speech-to-text instance and links |
| Which targets besides individual browsers: "All browsers", configured groups, or groups by tag? | The first two, with one type |
| Three priorities, `music`, `announcement` and `alarm`, as separate stream inputs? | Yes |
| A separate `audio` plugin, and clearer names for the two speech types? | Yes, before there are more instances to migrate |
| Does an agent refer to a text-to-speech instance for Read aloud, with a default in `speech/settings`? | Yes |
