# Audio routing and agents in flows

**Agreed 2026-12-31.** How far it is implemented is in the [plan](../../plan/README.md). Covers audio input from any browser, audio output to any set of speakers, and agents as nodes in flows. It extends [speech](speech.md). Where each object runs is drawn in the [audio overview](sound-overview.md).

The principle, from the owner: everything is a live object, an instance of one or more object types. An app such as Agents 1 is one composition of those objects, and a flow is another, more dynamic one. No type here is therefore made for one use case, such as a broadcast.

## Object types

| Object type | Role | Inputs and calls | Outputs |
| --- | --- | --- | --- |
| `audio.browser@1` | Device: the microphone and speaker of one browser | `audio`, `announcement`, `alarm`: streams | `microphone`: stream, `isTalking`: state |
| `audio.global-push-to-talk@1` | Router: the microphone of whichever browser is talking, and the reply back to the same browser | `reply`: stream. `start`, `stop`: calls | `microphone`: stream, `isActive`: state, `device`: state, the ID of the browser that talks or talked last, `isReplying`: state |
| `audio.speaker-group@1` | Fan-out: one stream to several speakers | `audio`, `announcement`, `alarm`: streams. `change`, `remove`: calls | `isPlaying`: state |
| `audio.player@1` | Source: plays an audio file or a URL, such as internet radio | `play`, `next`, `previous`, `playSource`, `stop`: calls. `folder`, `source`, `isRepeated`, `isShuffled`, `hasAutoplay`: states | `audio`: stream, `playedSource`, `isPlaying` and `isWaiting`: states, `finished`: event |
| `speech.speech-to-text@1` | Speech to text | `audio`: stream, `model`: state, `loadModel`: call | `heard`: event, `isListening`, `modelState`, `usedModel` and `fallbackReason`: states |
| `speech.text-to-speech@1` | Text to speech | `say`, `stop`, `loadModel`: calls. `model`, `voice`, `style`, `language`: states | `audio`: stream, `isSpeaking`, `usedModel`, `fallbackReason` and `modelState`: states, `finished`: event |
| `speech.snippet@1` | Predefined text to speech | `say`, `stop`: calls | `audio`: stream, `isSpeaking`: state, `finished`: event |
| `orchestrator.member@1` | Agent | `send`, `interrupt`, `stop` and more: calls | `answered`: event, `status`, `definition`, `mode`, `actions` and more: states. See [agents in flows](#agents-in-flows) |

## Instances

| Object type | Instances | Created by |
| --- | --- | --- |
| `audio.browser@1` | One for each connected browser: `<client>/sound` | The page, automatically |
| `speech.speech-to-text@1`, `speech.text-to-speech@1`, `speech.snippet@1`, `audio.player@1` | Any number | A user, in the flow editor or on the plugin's page |
| `audio.global-push-to-talk@1` | One for each destination, such as "Ask the house" | A user. Placed on any number of dashboards |
| `audio.speaker-group@1` | "All browsers", whose members are all instances of `audio.browser@1`, and any number of groups with configured members, such as "Upstairs" | "All browsers" by the plugin, the others by a user |
| `orchestrator.member@1` | One for each agent: `orchestrator/member-3` | A user, on the page Agents |

## Audio input: device or router

**`audio.browser@1` is a device.** An instance is one specific browser, and a link from its `microphone` carries only what is said in that browser.

**`audio.global-push-to-talk@1` is a router.** It captures nothing itself. When its button is held on a dashboard, the page calls `start` with the ID of its own `audio.browser@1` instance. The router then subscribes to the `microphone` of that instance, and sends its `reply` to the `announcement` of the same instance.

Both use a button, so the difference is only what a flow links to:

| | Link to a device | Link to a router |
| --- | --- | --- |
| Which browsers can talk to the flow | One | All that show the dashboard |
| Five tablets need | Five speech-to-text instances and five sets of links, since a stream input accepts one link | One of each |
| The reply is played | Where the link goes, always the same browser | In the browser that asked |

**How the router works:**

- **Only the browser itself can start its microphone.** `start` with the ID of another browser is refused. Everybody can use `start` and `stop`, also a guest.
- **One browser talks at a time.** Another one gets the message "<name> is talking". The router is released when the browser that talks disconnects.
- **A reply goes to the browser that talked last,** also after F1 has been started again. If nobody has talked yet, the router says so in `error`.

If a flow is only ever used from one browser, the device is enough and the router adds nothing. Voice activation, without a button, is number 34 in the [plan](../../plan/README.md#later). It would be another trigger for the same `start` and `stop`.

Instances in a flow:

```mermaid
flowchart LR
  subgraph in["Browsers: source"]
    K["Kitchen tablet<br>audio.browser@1"]
    H["Phone<br>audio.browser@1"]
  end
  subgraph server["F1 server"]
    subgraph audio["Plugin audio"]
      M["Ask the house<br>audio.global-push-to-talk@1"]
    end
    subgraph speech["Plugin speech"]
      L["House hears<br>speech.speech-to-text@1"]
      S["Anna<br>speech.text-to-speech@1"]
    end
    subgraph agents["Plugin orchestrator"]
      G["House agent<br>orchestrator.member@1"]
    end
  end
  subgraph out["Browser: destination"]
    K2["The active device<br>audio.browser@1"]
  end
  K -. microphone .-> M
  H -. microphone .-> M
  M -- "microphone → audio" --> L
  L -- "heard → send" --> G
  G -- "answered → say" --> S
  S -- "audio → reply" --> M
  M -. "reply → announcement" .-> K2
```

Solid lines are links in the flow. Dotted lines are streams that the router opens at runtime.

## Audio output: devices and groups

F1 itself is the source of a broadcast: music, notifications and alarms, triggered by any event in a flow. No button is involved. Someone's voice from a microphone is just one more source, and can be linked in the same way.

Instances in a flow:

```mermaid
flowchart LR
  subgraph server["F1 server"]
    subgraph logic["Plugin flow"]
      N["Notifications<br>flow.notifications@1"]
    end
    subgraph speech["Plugin speech"]
      T["Announcements<br>speech.text-to-speech@1"]
    end
    subgraph audioIn["Plugin audio"]
      R["Radio<br>audio.player@1"]
      P["Siren<br>audio.player@1"]
    end
    subgraph audioOut["Plugin audio"]
      A["All browsers<br>audio.speaker-group@1"]
    end
  end
  subgraph out["Browsers: destination"]
    K["Kitchen tablet<br>audio.browser@1"]
    H["Phone<br>audio.browser@1"]
  end
  N -- "warningArrived → say" --> T
  N -- "alarmArrived → play" --> P
  R -- "audio → audio" --> A
  T -- "audio → announcement" --> A
  P -- "audio → alarm" --> A
  A -. "all three inputs" .-> K
  A -. "all three inputs" .-> H
```

**Which speakers can be targeted:**

| Target | How | Status |
| --- | --- | --- |
| One browser | Link to its `audio.browser@1` instance | Supported |
| The browser that asked | `reply` of the router | Supported |
| All browsers | The instance "All browsers" | Supported |
| A configured set, such as "Upstairs" | Another instance of `audio.speaker-group@1` | Supported |
| By tag, such as every speaker with the room "Kitchen" | A group whose members are a live query | Possible later. Browsers have no room tag from the start |
| Speakers in Home Assistant, such as Sonos | As members of a group | Later, number 33 |

**Priority.** Each speaker, a device or a group, has one stream input for each priority:

| Input | Priority | While it is active |
| --- | --- | --- |
| `audio` | Lowest | Plays at full volume, such as music |
| `announcement` | Middle | The volume of `audio` is lowered to `announcementVolume` of [`audio/all-browsers`](#the-volume-during-announcements) |
| `alarm` | Highest | `audio` and `announcement` are muted completely |

**The browser does the mixing,** with one gain for each input. The reasons:

- Only the device knows everything that it is playing, also when it is a member of two groups or has a link of its own.
- The F1 server neither decodes nor mixes audio, so the load does not grow with the number of browsers.
- The change of volume is immediate, and not delayed by what is buffered.

A group only passes each input on to the same input of its members. Muted streams go on, so music continues where the broadcast is by then, and an announcement during an alarm is not heard. Another type of speaker, such as one in Home Assistant, must implement the priorities in its own plugin.

**Members of a group.** Only instances of `audio.browser@1` can be members. "All browsers" has every connected one, also one that connects while something is played, and can neither be changed nor removed. A member that is offline or fails does not disturb the others: `error` says which one it is when something is played, and the group tries it again after 1.5 seconds.

### The volume during announcements

`audio/all-browsers` has it as the input and the output `announcementVolume`, from 0 to 100 %, and it is 10 % from the start. A flow can set it, such as at night. It counts in every browser, also for what does not come through a group.

Other groups do not have it. A browser can be in several groups, and the browser is what mixes, so two groups could ask for two volumes.

### Streams with the same priority

Such as a reply and an announcement in all browsers, at the same time in one browser:

| Input | When a second stream becomes active |
| --- | --- |
| `audio` | It replaces the first |
| `announcement`, `alarm` | It waits until the first has ended, and is then played |

- **A waiting stream is buffered** for up to 60 seconds, so a short message is played from its beginning, also when its source has finished meanwhile.
- **One that is longer and still active** is not buffered further, and is played live from the moment that it is its turn. One that is longer and has ended is played with its last 60 seconds.
- **Active** means from the first piece until the piece with the mark *end*, or until the stream is closed. A link keeps a stream open also while nothing is played.
- **The inputs accept several senders,** with [`severalSenders: true`](protocol.md#a-stream-input-with-several-senders) in their definition. Any other stream input accepts one, and refuses the others with `busy`.

### More about output

**Several flows with announcements** use the same text-to-speech instance, whose `say` accepts any number of links and which queues the texts.

**Constraints:**

- Browsers block audio until the user has interacted with the page. A wall tablet must be touched once after each reload. What a silent page has missed is not played later.
- The microphone needs HTTPS or `localhost`. On another page, the instance of `audio.browser@1` only plays.
- All tabs of a browser are one client, and one of them owns the instance. The priorities hold for that tab: what another tab plays by itself, such as Read aloud, is not lowered or muted.
- Browsers are not synchronized with each other. Music in adjacent rooms will be slightly out of phase.

## The player

An instance of `audio.player@1` plays its `source`, which is either an audio file or a URL. It sends PCM with 48 kHz in stereo, in real time and half a second ahead.

- **ffmpeg decodes,** as a program that the plugin starts. The Docker image has it. Without it on the computer, WAV files up to 50 MB still work, and the player and the page say what is missing. `hasDecoder` of `audio/manager` says whether it is there.
- **Files** are WAV, MP3, FLAC, Ogg, Opus, M4A, AAC and WebM. They are in two folders, and a source begins with the name of its folder:

  | Folder | A source | What it is for |
  | --- | --- | --- |
  | Sounds | `sounds/Doorbell.wav` | Files up to 50 MB that are uploaded on the page Audio. They are in [every backup](backup.md#files-of-plugins) |
  | Music | `music/Jazz/Evening.flac` | A folder on the computer that F1 runs on, `musicFolder` of `audio/settings`. F1 only reads it, with its subfolders, and it is not in the backups. The list shows the first 5000 files |

- **The music folder is chosen with a folder picker.** Its value type `audio.server-folder@1` has a control that lists the folders of the computer that F1 runs on, with the call `listFolders` of `audio/manager`. It needs the access level Change, and it gives the names of folders, and how many audio files are in them, but no names of files. In a container, these are the folders of the container.
- **A player plays one folder,** in its input `folder`: `sounds/`, `music/` or one in it, such as `music/Jazz/`, with its subfolders. It is empty for all files.

  | Port | |
  | --- | --- |
  | `source` | One of the files in the folder, or a URL. When it is empty, `play` begins with the first file, or with a random one when it is shuffled. Another folder clears a source that is not in it |
  | `next`, `previous` | Play the file after or before the one that was played last, and go around at the end. They do not change `source` |
  | `isShuffled` | Random order. Each file is played once before any is played again, and `previous` goes back to what was played |
  | `hasAutoplay` | The next file follows when one has ended. It is off from the start, so that a doorbell plays only its own sound. A file that cannot be played is passed over, up to 10 in a row |
  | `isRepeated` | Repeats the file, and with `hasAutoplay` the folder |
  | `playedSource` | The output with what is played now. It is empty when nothing is |

- **The choices of `source` are in its value type,** `{ type: "audio.source@1", folder: "music/Jazz/" }`. Each player describes `source` in its own definition, and the type `audio.player@1` does not, since F1 refuses a port that is described with two value types. The Explorer, Flows and the page Audio then all have the same list.
- **Files are not objects.** Nothing is linked to a file and it has no state, and a folder with music would be thousands of objects. `audio/manager` lists them.
- **One player can have several sounds.** The call `playSource` plays another source once, and the player keeps its own. In a flow, a block Set value with `sounds/Doorbell.wav` is linked to it. It is a call of its own, and not an optional argument of `play`, since an event of a flow only fills arguments that are required. Two sounds at the same time need two players.
- **Nothing is decoded while nobody receives it.** A radio station that is linked to a group is received by the group, also when no browser is connected.
- **Without a receiver,** `play` of a file fails with a message. A file with `isRepeated` or `hasAutoplay` and a URL wait for one instead, and `isWaiting` is true meanwhile.
- **"Listen in this browser"** on the page Audio plays it once, only there, also when the player is linked to nothing. It has a stream of its own, `_preview`, and changes nothing about what the player does itself. "Play" on the page is the same call as in a flow.
- **A URL that is interrupted** is opened again after 1, 2, 5, 15 and then every 60 seconds. One without a known length, such as a radio station, is regarded as endless, and never gives `finished`.
- **A URL can be a playlist** (M3U, PLS) or HLS. Only `http` and `https` are allowed. Addresses in the home network are allowed too, since a player is made and configured in F1.
- **A new file or URL while it plays** is played at once.

## The plugins audio and speech

The generic plugin `audio` in `plugins/` defines the types for devices, routing, groups and playback. `speech` keeps the models, the voices, speech to text and text to speech.

**The device and the router both come from `audio`.** The microphone has nothing to do with speech: it is a source of audio, and speech to text is one possible consumer. Their instances have different owners, since they run in different places:

| Type | Defined by | Instances owned by |
| --- | --- | --- |
| `audio.browser@1` | Plugin `audio` | The page in the browser, which has the microphone and the speaker |
| `audio.global-push-to-talk@1` | Plugin `audio` | The plugin server of `audio`, so it exists whether or not a browser is connected |

`@f1/audio-sdk` has what other plugins need to record and play in a browser: `openMicrophone`, `playSound` with a priority, and the template `PushToTalkButton`.

**Migration.** Until 2026-12-31 the types were called `speech.speaker@1`, `speech.listener@1` and `speech.browser@1`, and a browser had the input `speaker`. Three plugins migrate what they have saved when they start:

| Plugin | Migrates |
| --- | --- |
| `speech` | Its saved instances, which keep ID, name and configuration |
| `flow` | Nodes that make such an instance, and links to `speaker`, which go to `announcement`. Both in deployed flows and in drafts |
| `dashboard` | Cards that have one of the type names |

The text of a script is not changed. One with an old name must be corrected by hand.

Until 2027-01-01, each uploaded file was an object of the type `audio.file@1`, and a player had the inputs `file` and `address`. The plugin `audio` migrates both when it starts.

## Text to speech is independent of browsers

The owner decided that a text-to-speech model is not linked to a browser.

- **How an agent sounds is a text-to-speech instance.** The agent definition refers to one, and without that the default in `speech/settings` is used.
- **The browser stores only whether playback is on.**

`TalkButton` and `ReadAloud` are UI templates and not objects. Any plugin can use them already, and their result belongs only to the page that they are on.

## Agents in flows

Agents are generic objects, and are exposed to flows like any other. Linking to one is the authorization, in the same way as writing a script is.

| Port of `orchestrator.member@1` | How it works |
| --- | --- |
| `send`, a call that can be linked | It needs the level Change, and the link is checked as its owner, the plugin `flow`. The role Plugin has a rule for this type in both apps. See [access control](access-control.md#links). A direct call from a guest is refused |
| `answered`: event, the complete reply as text | Once for each reply. What the agent says before it uses a tool, such as "I will look", is not a reply. When it is told two things at once, there is one reply for each message that it has answered before it reads the next. A reply from before a restart of F1 is not repeated |
| `status`: state, free, working, waiting or stopped | That of the `agent@1` instance, whose ID changes with the harness. Without one it is stopped |

`agent@1`, which a harness runs, is listed with the name of the harness, such as "Developer 1 in Pi", so that it is not mistaken for the agent that a flow links to.

**Runtime input.** The text comes from whoever uses the button, also a guest. What the agent can do with it is limited by its permission mode and its tools, which are configuration by a developer, and by the role that an administrator gives its client.

**One conversation.** Two users who send at the same time share the session of that agent instance.

### Tools

The agent has exactly the tools that are configured for it, and none for the home by default, as the owner decided.

- **The agent definition lists the tools,** in the output `tools` of `orchestrator.agent-definition@1`: `f1/find_objects` for a common one, and `flow/save_flow_draft` for one of a plugin. The form shows all that there are, from the call `offered` of `orchestrator/agent-tools`, grouped by plugin and level.
- **The code of the common tools is in the SDK,** as `@f1/sdk/agent-tools`. The plugin `mcp` and the orchestrator both use it, so the MCP server need not run. Plugins publish theirs as instances of `mcp-tools@1`, as before.
- **The orchestrator carries out each use,** and looks in the definition as it is at that moment. A tool that has been taken away is refused at once. A tool that is added comes with the next session.
- **The permission mode does not limit these tools.** It is about files and commands. An agent in the mode Plan can therefore control a lamp that it has a tool for, without running any command.
- **`actions` of `orchestrator.member@1`** lists the latest 50 things that the agent has done or changed, with the time. The page of the agent shows them.

### The client of a definition

The assistant chose this, 2027-01-02.

- **Each definition with tools has a client of its own,** such as `orchestrator-definition-3`. An administrator approves it with the role Agent, with a button on the page of the definition or the agent, or in Admin. Before that, a tool only answers that it waits.
- **The hub therefore enforces what the role may not do,** such as controlling an object with the tag `protected`, also through [links](access-control.md#links). Nothing depends on the model or on a check in the orchestrator.
- **It is one for a definition, and not for an agent,** since agents come and go with the teams, and each would have to be approved. What one agent did is in its `actions`, and the history names the client.
- **The secret of the clients** is derived from one that the orchestrator keeps as secret configuration, so it is in the backup and the approval lasts.
- **An agent cannot change what it is.** `@f1/orchestrator-sdk/access` has the rules for the role Agent that both apps use: Use of `orchestrator.member`, so that an agent can make a flow with a link to one, and Read of all else that the orchestrator and the model providers have. An agent could otherwise answer its own question about a command.

### The agent plugins in Home 1

| What | Change |
| --- | --- |
| `orchestrator`, `pi`, `simple-harness` | They are in `plugins` with their SDK, `@f1/orchestrator-sdk`, since they are generic. `apps` in their manifests is `["orchestrator", "home"]`, which declares compatibility |
| Activation | An administrator adds them in Admin. They are not approved by default in Home 1 |
| Runtime requirements | A reachable model. Pi must also be installed in the container |

Home 1 then has its own instances of the same types, in its own process. Commands of those agents run in the container of Home 1. Access to instances in another F1 app needs the gateway, number 37 in the [plan](../../plan/README.md#later).

## Decided

The owner, 2026-12-31:

- Broadcasts come from F1 (music, notifications, alarms) and are composed from generic objects. No object is made for broadcasting alone.
- Individual browsers remain targets of their own.
- A text-to-speech model is not linked to a browser.
- The agent plugins become generic and are enabled in Home 1. Communication between F1 apps comes later, through a gateway.
- Agents are exposed to flows without a separate opt-in for each agent.
- An agent has the tools that a developer or administrator configures.
- The router is an object of its own, `audio.global-push-to-talk@1`. The text on its button is "Push to talk".
- Speaker targets are individual browsers, all browsers and configured groups. Groups by tag may come later.
- The priorities are `audio`, `announcement` and `alarm`. An announcement lowers `audio`, and an alarm mutes both.
- There is a separate plugin `audio`, and the two speech types get the names above.
- An agent refers to a text-to-speech instance for Read aloud, with a default in `speech/settings`.
- Streams with the same priority: the latest `audio` replaces the one before it, announcements wait for each other, and so do alarms.
- `audio.player@1` also plays internet radio. The assistant had added it as an example, and the owner agreed to it.
- ffmpeg decodes for `audio.player@1`, as a program that the plugin `audio` starts. It is a new dependency, and is in the Docker image.
- The [overview](sound-overview.md) is on a new page Audio, together with speaker groups and audio files.
- The order of implementation: the plugin `audio` with the migration, the router, groups and priorities, then the [overview page](sound-overview.md), then [roles](roles.md), then agents in flows and in Home 1.
