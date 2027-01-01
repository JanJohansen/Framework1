# Plan

How far F1 is, what comes next, and every step on the way. [How we work](../docs/how-we-work.md) says how a step is carried out.

**A status is written in one place only.** The status of a part is on this page, and the status of a ticket is in the table at the end of the spec of its part. No other document says how far something is.

## Next

**Step 17** is implemented in this order, as the owner agreed 2026-12-31. [17.3 Roles](17.3-roles/spec.md) is next, and then [17.4 agents in flows](17.4-agents-in-flows/spec.md).

**[The log of F1](9.1-updating/tickets/06-the-log.md)** is built 2027-01-01, also [for Docker](9.1-updating/tickets/07-the-updater-in-the-log.md), and is to be tried in the tab Log of Admin. Two things are done by hand, once:

- **On the PC:** after the update, stop `bun start` and start it again, for each app. An update does not replace the supervisor.
- **On the server:** put the new `docker-compose.yml` in the folder of F1 and run `docker compose up -d`, as [the guide](../docs/docker-guide.md) says. The image has the supervisor already, so without this only the lines of the updater are missing.

**Built 2027-01-01 and to be tried:** the [Explorer shows type names](5.2-explorer/tickets/19-type-names-in-the-explorer.md), the log has a [line at each start](9.1-updating/tickets/08-a-start-is-seen-in-the-log.md), and the [first browser becomes an administrator](13.1-the-framework-and-apps/tickets/19-the-first-browser-is-an-administrator.md) on a new installation.

**To be tried first:** [17.1 Audio](17.1-audio/spec.md) and [17.2 the audio overview](17.2-audio-overview/spec.md), built 2026-12-31. Update and restart both Home 1 and Agents 1, since what they have saved is migrated when they start. Make a backup first.

- **What worked before still works:** flows with a microphone or text to speech, dashboards with them, and Read aloud at an agent. The links to a browser now go to `announcement`.
- **On the page Audio:** create a speaker group, upload a WAV and an MP3, choose a music folder, and create a player, also one with the URL of a radio station.
- **In a flow:** link a notification of the level alarm to `play` of a player, and its `audio` to `alarm` of "All browsers". Music on `audio` is lowered by an announcement and muted by the alarm.
- **On a dashboard:** a card with a global push to talk, held in two browsers. The reply is played in the one that asked.
- **The overview** shows all of it, and highlights what is played.
- **How an agent sounds** is chosen in its definition, with a default on the page Speech, under Models.
- **[What the owner found](17.1-audio/tickets/10-what-the-owner-found.md)** is built 2027-01-01: "Listen in this browser" at a player, and the button for the right panel at its edge.
- **Only the owner can try** a real microphone, real speakers and a real radio station. The tests use made-up ones.
- **[What a player plays](17.1-audio/tickets/11-what-a-player-plays.md),** built 2027-01-01: a file or a URL, sounds that are in the backups, and a music folder that is not. Uploaded files and players are migrated.
- **[The volume during announcements](17.1-audio/tickets/12-the-volume-is-a-port.md)** is a port of "All browsers".
- **[The folder picker](17.1-audio/tickets/13-the-folder-picker.md)** for the music folder, **[a player that plays a folder](17.1-audio/tickets/14-a-player-plays-a-folder.md)** with next, previous, shuffle and autoplay, and ["Save configuration"](15.1-the-new-ui/tickets/22-save-only-what-has-changed.md) that is disabled when everything is saved, built 2027-01-01.
- **Also built 2027-01-01:** the [button of a hidden panel](15.1-the-new-ui/tickets/21-a-collapsed-panel-tells-of-new-content.md) lights up when there is something new in it, and the Explorer says [what an object is for](5.2-explorer/tickets/18-what-an-object-is-for.md).

**What the owner asked for after having tried flows** is built 2026-12-31 and is to be tried after an update:

- **[Speech in the flow editor](16.2-speech/tickets/16-speech-blocks-in-the-flow-editor.md)** works in both directions, as the owner confirmed 2026-12-31. Then [the voice became a list](16.2-speech/tickets/18-the-voice-is-chosen-from-a-list.md) everywhere, which is to be tried.
- **[The sound of a browser](16.2-speech/tickets/17-the-sound-of-a-browser-by-itself.md)** is there without turning anything on. The browser asks for the microphone the first time that the button is held.
- **[Video without a setting](16.3-video/tickets/05-video-without-a-setting.md),** and **[the Explorer only for administrators](5.2-explorer/tickets/17-only-for-administrators.md).**
- **[Popups lie over the page](12.1-notifications/tickets/15-popups-lie-over-the-page.md)** and take no room from it.

**[The interface of OpenAI](16.2-speech/tickets/12-the-interface-of-openai.md)** for speech, built 2026-12-31, is to be tried: another program uses the voices of F1 at `http://<the PC>:4310/v1`, with the key from the page Speech. That the server uses the graphics card of the PC works, as the owner confirmed the same day.

**[Speech that begins sooner](16.2-speech/tickets/14-speech-begins-sooner.md)** is built 2026-12-31 and is to be tried after a restart, with Read aloud at an agent and a long answer. A voice must be chosen, unless the model is Pocket TTS.

**[Edda](16.2-speech/tickets/15-edda-and-plapre.md),** which hears Danish, is built 2026-12-31 and is to be tried: restart Agents 1, install it under Models on the page Speech, and hold the button for talking while answers are read aloud in Danish.

**[Video](16.3-video/spec.md)** is built 2026-12-31 while the owner was away, for Home 1, and is to be reviewed and tried. Everything has been tested with made-up cameras only. Restart Home 1 first. Then:

- **A browser as a camera:** the page Video, on the computer that F1 runs on or with HTTPS.
- **The node Video** in flows, in Display: link the video of a camera to it. It can be a card on a dashboard, and so can the camera itself.
- **The cameras of Home Assistant:** the video of a Reolink camera works in a flow, as the owner confirmed 2026-12-31. It no longer has to be turned on.

**After step 17** come [model providers](14.1-the-orchestrator/tickets/28-model-providers.md), when the owner has answered the [question](questions.md) about them. English is by far the most important language for speech, and Danish is nice to have, as the owner said 2026-12-31. Then comes [progress and words everywhere](15.1-the-new-ui/tickets/20-progress-and-words-everywhere.md), which is agreed.

**What the owner found when speech was tried first** is built 2026-12-31, in the tickets [11](16.2-speech/tickets/11-what-the-owner-found.md) of speech and [19](15.1-the-new-ui/tickets/19-progress-tabs-and-words.md) of the UI. The generation of speech is good, and the PC serves both the language model and the voices.

**[Speech](16.2-speech/spec.md) is built** 2026-12-31, for Agents 1 and Home 1, and is to be tried. It has been tested with made-up models, and the real ones have spoken, cloned and heard through the plugin, but nobody has listened to them or used a real microphone. Restart Agents 1 first:

- **Models** on the page Speech: the first six are installed on the owner's PC.
- **A voice:** record 10 to 20 seconds, compare the two recordings, and hear it with VoxCPM2, OmniVoice and Pocket TTS, in Danish too. Then a snippet with a style, such as cheerful.
- **The volume of a voice:** [Normalize the volume](16.2-speech/tickets/10-the-volume-of-a-voice.md) is turned on for a new voice, and can be turned on for one that is there already.
- **Talking to an agent:** hold the button below the conversation, correct the text and send it, with Read aloud turned on. The voice is chosen under "This browser".
- **Home 1** can use the models of the PC, with the same key on both computers and the address of the PC in Home 1. Windows then asks whether the port 4310 may be reached. This has only been tried on one computer.
- **In flows** of Home 1: a browser is a microphone and a speaker. It needs HTTPS.


The owner has tried the [notifications](12.1-notifications/spec.md), as confirmed 2026-12-29. What the owner found is built, in the tickets 09, 11, 12 and 13, and so is the first half of the [API of scripts](../docs/design/script-api.md#f1-in-scripts): scripts read with `f1`. Ticket 10, scripts that modify objects, is put off. The block [Log](7.2-the-look-of-nodes/tickets/09-the-log.md) works, as the owner confirmed 2026-12-29. The [example that finds low batteries](../plugins/flow/examples/low-batteries.f1.json) and the block Button work, as the owner confirmed 2026-12-29. So does [one command for a lamp](4.4-controlling-devices/tickets/06-one-command-for-a-lamp.md), confirmed the same day.

[The framework and apps](13.1-the-framework-and-apps/spec.md) was built 2026-12-29, and is to be tried too:

- **The home** works as before after a restart, with everything that it has saved, and is called Home 1.
- **Plugins in Admin:** each has an icon, can be removed and added again, and Home Assistant can be there several times. A plugin that is put in `data/plugins` is found with "Look again".
- **Tags:** the lists have a filter for each tag, and a group on a dashboard can be of any type.
- **The print shop,** a made-up app: `bun run print-shop`, and then `http://localhost:4200`. It has its own look, logo and switch.
- **The plugin template:** `bun start --template` shows its tank and bell, with a control of their own for a strength. The owner has tried it, and it looks good.

The owner has tried the most of it, 2026-12-29, and found that it works well. The points that the owner had are built, in the tickets 14 and 15, and the owner has confirmed Admin and MCP after a restart, the same day.

**The new UI is built** 2026-12-30, [part 15.1](15.1-the-new-ui/spec.md), and is to be tried:

- **The themes** Night, Lagoon and Violet, at the right end of the top bar. Workshop, which changes the shapes too, is in the print shop.
- **Each page in the new look,** above all the Explorer, Admin and a dashboard with lamps that are on, and the values in the heading of a group.
- **What fails and what waits,** with the signs in the navigation, in the footer and on the bell.

**All 22 suggestions of the [evaluation of the pages](15.1-the-new-ui/tickets/11-the-pages-as-a-user-sees-them.md) are built** 2026-12-31, for F1, Home 1 and Agents 1, and are to be tried:

- **The button that hides the left panel** is on the edge of the panel, so the title and the tabs [never move](15.1-the-new-ui/tickets/13-the-title-and-the-tabs-stay.md).
- **[Clear buttons](15.1-the-new-ui/tickets/12-clear-buttons.md),** and [the same filters everywhere](15.1-the-new-ui/tickets/14-the-same-filters-everywhere.md), with the objects of F1 itself on request.
- **[Less that distracts](15.1-the-new-ui/tickets/15-less-that-distracts.md)** and [the rest](15.1-the-new-ui/tickets/16-the-rest-of-the-suggestions.md), above all on a dashboard while it is edited, in Recording of History, and on a phone.
- **[Refusing a client](15.1-the-new-ui/tickets/17-refusing-a-client.md)** that waits, in Admin.

**To be tried:** [calls and readings in the Explorer](15.1-the-new-ui/tickets/18-calls-and-readings.md), such as those of an agent, have a new layout, built 2026-12-31.

**To be tried first:** [the graph as an editor](14.1-the-orchestrator/tickets/18-the-graph-as-an-editor.md) in the [orchestrator of agents](14.1-the-orchestrator/spec.md), part 14.1, which is called Agents 1, built 2026-12-30. It is tried with `bun run agents`, and then `http://localhost:4300`. Qwen4 stays the model for agents, and the comparison with Muse-Glimmer has ended, as the owner decided the same day.

**To be tried:** [what the review of Agents 1 found](14.1-the-orchestrator/tickets/26-what-the-review-found.md), which is corrected, [the owner's answers about it](14.1-the-orchestrator/tickets/27-the-answers-about-the-review.md), such as a limit of agents that is never exceeded and a button that stops all teams, [a command for each new folder](14.1-the-orchestrator/tickets/25-a-command-for-each-new-folder.md) of a task, all built 2026-12-30.

**To be tried:** the Explorer says which [plugin a type belongs to](5.2-explorer/tickets/16-the-plugin-of-a-type.md), built 2026-12-30.

**To be tried:** the [administrator code in the terminal](13.1-the-framework-and-apps/tickets/16-the-code-is-in-the-terminal.md), built 2026-12-29. It is only seen when no approved browser is an administrator, such as the first time an app is started.

The [browser tests are gentler](13.1-the-framework-and-apps/tickets/17-gentler-browser-tests.md) since 2026-12-29. The computer [froze](13.1-the-framework-and-apps/tickets/18-the-computer-freezes.md) at times while tests ran. The tests are now further away from what the owner uses, and the owner has not seen it since. A probe beside them catches the next freeze, if there is one.

**Found on the server** 2026-12-31, when its disk was full: [a full disk](8.3-docker/tickets/08-a-full-disk.md) is to be said plainly, which is not built. [F1 stops in time](8.3-docker/tickets/09-f1-stops-in-time.md) is built.

Two things about [Docker](8.3-docker/spec.md#tickets) are seen by themselves: that F1 starts when the server is restarted, and that the certificate is renewed.

## Steps and parts

A **step** is a large piece of F1. It is divided into **parts**, and each part has a folder here with a spec and its tickets. The number of a part is its name and not its place in the order. The newest step is at the top.

| Step | Part | Status |
| --- | --- | --- |
| **17. Audio, roles and agents in flows** | [17.1 Audio](17.1-audio/spec.md): devices, speaker groups, priorities, push to talk and playback | To be tried |
| | [17.2 Audio overview](17.2-audio-overview/spec.md): a drawing of all audio objects and where they run | To be tried |
| | [17.3 Roles](17.3-roles/spec.md): guest, developer and administrator, and protected objects | Not started |
| | [17.4 Agents in flows](17.4-agents-in-flows/spec.md): agents in Home 1, linked in flows, with configured tools | Not started |
| **16. Speech and streams** | [16.1 Streams](16.1-streams/spec.md): sound, and later video, goes from one object to another | Done |
| | [16.2 Speech](16.2-speech/spec.md): a plugin that speaks and listens, with voices that are made on a page | To be tried |
| | [16.3 Video](16.3-video/spec.md): cameras on dashboards, in flows and in the Explorer | To be tried |
| **15. A new UI** | [15.1 The new UI](15.1-the-new-ui/spec.md): more modern and unified, with themes, and without a UI library | To be tried |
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
| | [8.6 TeamSpeak 3](8.6-teamspeak/spec.md): a plugin of its own that reads a server, with its channels, who is in them, and above all how many, and a guide for plugin developers | Done |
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
