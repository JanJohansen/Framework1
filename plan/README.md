# Plan

How far F1 is, what comes next, and every step on the way. [How we work](../docs/how-we-work.md) says how a step is carried out.

**A status is written in one place only.** The status of a part is on this page, and the status of a ticket is in the table at the end of the spec of its part. No other document says how far something is.

## Next

In this order:

1. [18.1 Faster tests](18.1-faster-tests/spec.md), which is agreed.
2. [17.3 Roles](17.3-roles/spec.md), when its [questions](questions.md) are discussed.
3. [17.4 Agents in flows](17.4-agents-in-flows/spec.md).
4. [Model providers](14.1-the-orchestrator/tickets/28-model-providers.md), when the [question](questions.md) about them is answered.
5. [Progress and words everywhere](15.1-the-new-ui/tickets/20-progress-and-words-everywhere.md), which is agreed.

[A full disk](8.3-docker/tickets/08-a-full-disk.md), which F1 is to say plainly, is not built either, and has no place in the order yet.

## To be tried

What is built and waits for the owner. A line is removed when the owner has confirmed it, and the ticket then gets the status Done. What is found becomes a ticket.

| # | Where | What to try | Tickets |
| --- | --- | --- | --- |
| 1 | Server | The new `docker-compose.yml` is in use, 2027-01-01. The lines of the updater are only written during an update: install the next version from the page, and then choose the source of the update in the tab Log | [9.1: 07](9.1-updating/tickets/07-the-updater-in-the-log.md) |
| 2 | Agents 1 | Hold the button for talking at an agent, and hear a long answer. In Danish, with Edda installed on the page Speech. | [16.2](16.2-speech/spec.md): 07, 09, 14, 15, 17 |
| 3 | Home 1 | A browser is a camera. Open the page Video, turn the camera on, and allow it in the browser. It is then an object of its own, `video.browser@1`, and not an output of the browser under Audio. It needs HTTPS, or the computer that F1 runs on. Show it with the node Video, and on a dashboard | [16.3](16.3-video/spec.md): 01, 02, 03, 05 |
| 4 | Agents 1 | A walk through all of it with the assistant, which the owner asked for, 2027-01-01, to get the big picture. Then a team is edited in the graph | [14.1: 18](14.1-the-orchestrator/tickets/18-the-graph-as-an-editor.md) |
| 5 | Agents 1 | In the same walk: the limit of agents, and a command that F1 runs in the new folder of a task before the agent begins, such as `bun install` | [14.1](14.1-the-orchestrator/spec.md): 25, 26, 27 |
| 6 | Agents 1 | “Stop all teams” is in the card Agents on the page Overview, beside the link to the agents | [14.1: 29](14.1-the-orchestrator/tickets/29-what-the-owner-found-on-the-overview.md) |
| 7 | Home 1 | The output Error is in the Explorer on every object. In a flow, tick Error under “Shown on the node” in the tab Node, and link it to the new input Errors of Send notification | [5.2: 20](5.2-explorer/tickets/20-the-output-error-is-shown.md) |
| 8 | Home 1 | The page Audio, tab Overview: only audio objects have boxes, and what sends events to them is a line of text in the box, which opens the flow | [17.2: 03](17.2-audio-overview/tickets/03-only-audio-objects-are-prominent.md) |
| 9 | Agents 1 | Read aloud at an agent is a switch. Turn it on while the graphics card is full: Pocket TTS speaks, and the page says why. The order of the models is in the settings on the page Speech, tab Models | [16.2: 20](16.2-speech/tickets/20-what-the-owner-found-with-agents.md) |
| 10 | Home 1 | TeamSpeak is connected on the PC and on the server with the new version, 2027-01-01. What is left is seen by itself: if the server shuts F1 out again, the log has “has shut F1 out for a while” once, and F1 connects by itself when the time has passed | [8.6: 06](8.6-teamspeak/tickets/06-the-server-shuts-f1-out.md) |

Nothing is to be done about these, which are seen by themselves: F1 starts when the server is restarted, stops in time, and only offers a version that can be downloaded, and the certificate is renewed ([8.3](8.3-docker/spec.md#tickets): 02, 03, 09, 10). The computer has not [frozen](13.1-the-framework-and-apps/tickets/18-the-computer-freezes.md) again while tests run.

## Steps and parts

A **step** is a large piece of F1. It is divided into **parts**, and each part has a folder here with a spec and its tickets. The number of a part is its name and not its place in the order. The newest step is at the top.

| Step | Part | Status |
| --- | --- | --- |
| **18. Development** | [18.1 Faster tests](18.1-faster-tests/spec.md): only the tests that a change can affect run before a commit, and everything on GitHub | Being built |
| **17. Audio, roles and agents in flows** | [17.1 Audio](17.1-audio/spec.md): devices, speaker groups, priorities, push to talk and playback | Done |
| | [17.2 Audio overview](17.2-audio-overview/spec.md): a drawing of all audio objects and where they run | Being built |
| | [17.3 Roles](17.3-roles/spec.md): guest, developer and administrator, and protected objects | Not started |
| | [17.4 Agents in flows](17.4-agents-in-flows/spec.md): agents in Home 1, linked in flows, with configured tools | Not started |
| **16. Speech and streams** | [16.1 Streams](16.1-streams/spec.md): sound, and later video, goes from one object to another | Done |
| | [16.2 Speech](16.2-speech/spec.md): a plugin that speaks and listens, with voices that are made on a page | To be tried |
| | [16.3 Video](16.3-video/spec.md): cameras on dashboards, in flows and in the Explorer | To be tried |
| **15. A new UI** | [15.1 The new UI](15.1-the-new-ui/spec.md): more modern and unified, with themes, and without a UI library | Being built |
| **14. An orchestrator of agents** | [14.1 The orchestrator](14.1-the-orchestrator/spec.md): an app that shows and controls AI agents, alone or in teams | To be tried |
| **13. A framework for any app** | [13.1 The framework and apps](13.1-the-framework-and-apps/spec.md): the framework knows nothing about homes, the home automation app Home 1 is built on top of it, and plugins are found and then added by an administrator. The design is agreed | Done |
| **12. Notifications** | [12.1 Notifications](12.1-notifications/spec.md): F1 tells people that something has happened, flows send notifications, and scripts find objects by themselves | Done |
| **11. Agents** | [11.2 Agents that run and control](11.2-agents-that-run-and-control/spec.md): an agent deploys flows, and controls devices | Done |
| | [11.1 Agents](11.1-agents/spec.md): an MCP server, so that an AI agent can look around in F1 and make dashboards, flows and scripts | Done |
| **10. Dashboards** | 10.4 [Card types from plugins](../docs/design/card-types.md): a plugin adds its own types of cards, with settings and an editor. The design is agreed | Put off |
| | [10.3 Dashboards in a format](10.3-dashboards-in-a-format/spec.md): a dashboard is made for a format, such as 16:10 lying, and looks the same on every screen | Done |
| | [10.2 Pages that fill themselves](10.2-pages-that-fill-themselves/spec.md): a card that finds its objects by itself, such as all lamps, or everything in a room | Done |
| | [10.1 Dashboards](10.1-dashboards/spec.md): pages that a user puts together from cards, such as a device, a value or a saved view of history | Done |
| **9. F1 on the home server** | [9.1 Updating F1](9.1-updating/spec.md): the page says that there is a new version, and a button restarts F1 with it | Done |
| | [8.2 Backup](8.2-backup/spec.md): what F1 has saved in a file each night, and back again | Done |
| | [8.7 Settings of plugins in the UI](8.7-plugin-settings/spec.md): the addresses, the token and the login of Home Assistant and TeamSpeak are set in Admin and not in `.env` | Done |
| | [8.3 Docker](8.3-docker/spec.md): F1 in a container on the home server of the owner, where it starts by itself. The server is x64. F1 is opened by IP address, or by a name that the router of the owner gives it, so the names that F1 accepts must be a setting. It gets HTTPS at a name in the domain of the owner, and new versions from the page | Being built |
| **8. F1 every day** | [8.1 The property panels](8.1-property-panels/spec.md): a better layout of the panel in the flow editor and of the object in the Explorer | Done |
| | [8.6 TeamSpeak 3](8.6-teamspeak/spec.md): a plugin of its own that reads a server, with its channels, who is in them, and above all how many, and a guide for plugin developers | To be tried |
| | [8.5 A history plugin](8.5-history-plugin/spec.md): choosing what is recorded and seeing how much room it takes, and a browser with several values in one drawing, events beside them, and zoom | Done |
| | [8.4 History from Home Assistant](8.4-history-from-home-assistant/spec.md), for every output that F1 records. It fills the time before F1 recorded, and the gaps when F1 was not running | Done |
| | [8.8 Saved views of history](8.8-saved-views/spec.md): what is seen in Browse is saved under a name, and is found again in a tree with folders | Done |
| **7. Custom node UI** | [7.1 The code editor](7.1-code-editor/spec.md): suggestions and mistakes in scripts, and a large window | Done |
| | [7.2 The look of nodes](7.2-the-look-of-nodes/spec.md): a plugin decides what its nodes look like, all nodes can be resized, and there is a graph, a button and a slider | Done |
| | [7.3 The object in the flow editor](7.3-the-object-in-the-flow-editor/spec.md): the property editor of the Explorer beside the flow, for the selected device | Done |
| **6. Flows** | [6.1 Links](6.1-links/spec.md): F1 carries data from an output to an input | Done |
| | [6.2 The flow engine](6.2-flow-engine/spec.md): flows that run on the server | Done |
| | [6.3 The flow editor](6.3-flow-editor/spec.md): drawing them, with the generic node look and property editor | Done |
| | [6.4 Script types](6.4-script-types/spec.md): a script that is made once and used in many flows, in versions, and default values for inputs | Done |
| | [6.5 Export and import](6.5-export-and-import/spec.md): flows and script types as files, and replacing a device with all its links | Done |
| **5. The page** | [5.1 Main frame and admin plugin](5.1-main-frame-and-admin/spec.md) | Done |
| | [5.2 The Explorer](5.2-explorer/spec.md): everything that exists, and how it is connected | Done |
| | [5.3 The property editor](5.3-property-editor/spec.md): configuration, tags, inputs and calls | Done |
| | [5.4 Object UI from plugins](5.4-object-ui-from-plugins/spec.md): a plugin decides how its own objects look | Done |
| | [5.5 The look of the UI](5.5-the-look-of-the-ui/spec.md). It comes before 5.4 | Done |
| | [5.6 History](5.6-history/spec.md): what is recorded, and seeing it on each output. It comes before 5.4 | Done |
| **4. Home Assistant** | [4.1 First working slice](4.1-first-working-slice/spec.md): a server, the Core DB, the Home Assistant plugin and a page, which only read | Done |
| | [4.2 Switching lamps](4.2-switching-lamps/spec.md): the first way to change something | Done |
| | [4.3 Devices as the objects](4.3-devices-as-objects/spec.md): one object for each device, with the entities as its ports | Done |
| | [4.4 Controlling devices](4.4-controlling-devices/spec.md): lamps, switches, settings and buttons | Done |
| **3. Protocol** | Messages, fan-out and reconnecting. Result: the [design](../docs/design/protocol.md) | Done |
| **2. Core DB** | Its interface, performance, live queries, saving and history. Result: the [design](../docs/design/core-db.md) | Done |
| **1. Object model** | Objects, types and ports. Result: the [glossary](../GLOSSARY.md) and the first [decisions](../docs/decisions/) | Done |

## Later

The owner wants these later. Their order is not decided. Everything that is put off is added here at once.

| # | What | Waits for |
| --- | --- | --- |
| 2 | A faulty node: what a thread for each flow does not solve. See the [questions](questions.md#to-investigate) | An investigation |
| 3 | A first small device, such as an ESP32 | A design discussion |
| 4 | Access rules for dashboards: who may see and change which. The owner wants them, but not at first, 2026-12-26 | [Roles](17.3-roles/spec.md) work |
| 5 | [Card types from plugins](../docs/design/card-types.md), part 10.4. The design is agreed, 2026-12-30. Put off by the owner, 2026-12-27 | The owner wants it |
| 6 | Scripts that decide what a [page that fills itself](10.2-pages-that-fill-themselves/spec.md) shows | It is seen what its choices cannot do |
| 7 | More types of cards for dashboards, such as pictures, and a gauge as a block in flows | The owner chooses which |
| 8 | [Plugins from outside this repo](../docs/architecture.md#developing-and-deploying-plugins-separately): updating them, and the fallback with the plugin's own Vue. Agreed in the architecture, and put off by the specs of 4.1 and 5.1. The description file and finding plugins in a folder are in [part 13.1](13.1-the-framework-and-apps/spec.md) | Somebody makes a plugin outside this repo |
| 10 | Subflows: a flow that is used as a node in other flows, also as a type that is made once and reused in many places, as [script types](../docs/design/script-types.md) are. The owner asked for it, 2026-12-27 | A design discussion |
| 11 | Choosing what [agents](../docs/design/mcp.md#what-leaves-the-home) do not see, such as a plugin with names of people. It is a list that an administrator chooses, empty from the start, as the owner agreed 2026-12-30 | The owner wants to hold something back |
| 12 | Notifications on a phone where F1 is not open, through web push or the app of Home Assistant. The owner finds it interesting, 2026-12-28 | Notifications |
| 13 | Notifications to one person. The owner wants F1 to be prepared for it, 2026-12-28 | Users, and together with 1 |
| 14 | `f1.announce` in [scripts](../docs/design/script-api.md#modifying), so that a script has objects of its own | A design discussion |
| 16 | Muting the notifications about a single device | It is seen whether it is needed |
| 17 | Values that change together arrive together: F1 gives an object all that its links carry from one change in one message, and a block calculates once. A script still gets one `onChange` for each input, so the owner is not sure that it is worth it, 2026-12-29 | It is seen whether it is needed |
| 18 | Flows without glitches. `A and not A` is true for a moment when A turns on, since the way through the block "not" is longer. A flow would be calculated in order, which cannot include devices, timers and scripts that wait. Perhaps never, as the owner said 2026-12-29 | A design discussion |
| 19 | [Scripts that modify objects](12.1-notifications/tickets/10-scripts-that-modify-objects.md). Put off by the owner, 2026-12-29. What it may change is agreed, 2026-12-30 | The owner wants it |
| 20 | [Finding plugins to download](../docs/design/framework-and-apps.md#finding-plugins-to-download), with catalogues for each app. The owner wants F1 to be prepared for it, 2026-12-29 | Somebody makes a plugin that others want |
| 21 | [Several repos](../docs/design/framework-and-apps.md#several-repos-later) for the framework and the apps, perhaps with a workspace in VS Code. The owner's idea, 2026-12-29 | A second app that is used, and an [investigation](questions.md#to-investigate) |
| 22 | Blocks of other plugins that run in the engine. They can decide how nodes look, and add entries that [make an object](../docs/design/node-ui.md#blocks-from-other-plugins). Found 2026-12-29 | An app needs it |
| 24 | What the generic plugins call the platform. Some texts say F1, such as those about backups in Admin, also in an app with another name. Found with the [print shop](../docs/design/framework-and-apps.md#the-print-shop), 2026-12-29 | Another app that people use |
| 25 | A plugin that may [add instances](../docs/design/framework-and-apps.md#several-instances-of-a-plugin) of another, when an administrator has allowed it. Only administrators can today | Something needs it, such as an orchestrator |
| 26 | Removing `apps/server`, which leads an F1 from before 2026-12-29 to where the program is now when it gets a new version | No home runs such an old version |
| 28 | How the [prototype of the orchestrator](14.1-the-orchestrator/tickets/01-a-prototype-of-what-is-seen.md) looks. The owner finds so far that it works well, and lets another agent look at the visual side, 2026-12-30 | The owner brings what that agent finds |
| 31 | A complete refactor of the UI with a UI library for the general things, such as buttons, texts, small popups and badges, so that F1 is much more modern, attractive and unified, and with themes to choose from. The owner wants it, 2026-12-30, and does not mean the flow editor, which needs no library. It replaces the [decision from 2026-12-24](5.5-the-look-of-the-ui/spec.md#decisions) to use none. Number 28 can be a part of it. The owner decided the same day: a theme is a set of colours, corners, spacing and font that each person chooses for their browser, in dark and in light, and an app says which one it begins with. The library is chosen by looking at the same real pages of F1, made with two or three of them. Another agent gives a third opinion on the choice | New research |
| 32 | What [video](16.3-video/spec.md) does not do yet: recording, motion found by F1, two-way sound, turning a camera, a still picture as a value, and WebRTC, which has less delay | The owner wants it, after having tried video |
| 33 | Speech through the speakers in Home Assistant, which is a new thing for F1 to do in the home. The owner, 2026-12-31 | [Speech](16.2-speech/spec.md) works |
| 34 | Listening without a button. The owner wants only push to talk at first, 2026-12-31 | [Speech](16.2-speech/spec.md) works |
| 35 | Models for images, such as those of Unsloth, through a [model provider](../docs/design/model-providers.md). The owner, 2026-12-31 | Model providers |
| 36 | A page that is left for another one in the same tab stays connected for a while, since the browser keeps it for the button Back. F1 then says that the browser is online, and what a flow says there is not heard. Found 2026-12-31 | Somebody notices it |
| 37 | Communication between F1 apps, such as Home 1 and Agents 1, through a gateway that defines what is exposed to and from the local app. The owner, 2026-12-31 | The owner wants to use the objects of one app in another |
| 27 | [A fence](../docs/research/fencing-agents.md) held by the operating system around the commands of agents. The design is prepared for it, as the owner decided 2026-12-29 | Agents are to run commands without asking |
| 38 | A generic access control: who may read, change and call what, for every port and object, and not only calls for administrators. Today, every approved client can read all states and events, also the [log of F1](9.1-updating/tickets/06-the-log.md). The owner asked for it, 2027-01-01 | A design discussion, which builds on the [roles](../docs/design/roles.md) |
| 39 | [TinyASR](https://www.marktechpost.com/2026/12/29/telegram-tinyasr-apache-2-on-device-speech-recognition/) of Telegram as a model that hears: about 35 MB, without a graphics card, in 75 languages. It turns speech into text, and cannot read aloud. The owner wants to try it, 2027-01-01 | Research: whether it knows Danish, how it compares with Parakeet and Edda, its licence, which the sources disagree about, and how it runs on Windows |
| 40 | The log of an update on a PC marks the line of Bun about `.env` as `stderr`, although it is no error. The owner leaves it for now, 2027-01-01 | The owner wants it |

Small things that can be done at any time:

- The [priorities](../docs/design/talking.md#audio-output-devices-and-groups) hold for one tab of a browser. An alarm does not mute what another tab reads aloud. Found 2026-12-31
- What the [address](../docs/design/main-frame.md#the-address-shows-the-same-view) does not say yet: the filters and the search in the Explorer, what is open and drawn in Architecture, whether Programs shows those that are not connected, the window of a script type, the history that is opened from a flow, and the search and the filters in the list of Browse
- The start of a plugin server in the SDK. The TeamSpeak and Home Assistant plugins have nearly the same `main.ts`, and the same way of trying to connect again. That of agents is the same too
- Going through which ports the Home Assistant plugin gives as settings, which is the only heading that F1 has for ports. The owner asked for it, 2026-12-26
- Filters below the search in the flow editor, such as the flows that have stopped, or the objects of one room. The owner suggested it as something to consider. The objects are already divided by room or type, so it can be seen first whether more is needed
- Browser tests of flows that sometimes run out of time when everything is tested at once, and pass alone: `flow-types`, `flow-code` and `flow-object`. In `history`, a click on a field sometimes does not reach it, 2026-12-27. `editing` waits 5 seconds for the first load in development mode, which takes 3 to 5 while a game runs on the same computer
- What is written several times: the frame of a window that asks something, in six components, and what the tools for agents say when something is wrong, in the plugins for dashboards and flows
- The test "the page is told while it runs, and stopping the team ends it" in `new-folder-command` hung once, 2026-12-31, with `F1_THREADS=2`. The folder of the task was still in use then, so the command had perhaps not ended when the team was stopped, which would be a bug in `run-command.ts`. That a command survives when it is interrupted while PowerShell starts it was tried 126 times, and did not happen. The cause is not known
- An agent that is removed while its first connection after a start is being made can stay among those that wait for approval
- An agent has its address under MCP in Admin, but none in the list of clients, where browsers have one. F1 itself only knows that of the plugin for agents. The owner found it slightly inconsistent, 2026-12-28
- What the two values of a boolean mean, such as "true (open)" for a door
- The ports of a script can be on or off, a number, a text or anything. A choice, such as the mode of a heat pump, would let its output go to such an input
- The log of a script from before it was selected
- Compressing the files of the page on their way to the browser. The code editor is 12 MB, and would be 2.8 MB. It matters only on a slow network, since the browser keeps them
- A way for a type to say that a text cannot be empty, such as an address in the configuration. The Explorer then refuses it
- Recording policies that users add themselves, such as one that keeps everything for ever. Each is made for a type of value, and can only be chosen where it fits, as the owner agreed 2026-12-26. Until then, the ages of the three can be changed. It needs a call that makes the object, and a place in the Explorer

## Open questions

What must be decided or investigated before a later step is in [questions](questions.md).
