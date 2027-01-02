# Framework1

Framework1, or F1 for short, is a plugin-based framework in which everything that runs is represented by live, typed objects that find each other through a central registry.

The words here are used in the code, on the page and in the documents alike. An app has a glossary of its own for what only it has, such as that of [Home 1](apps/home/GLOSSARY.md). How [some of them](#words-on-the-page) are written on the page, and the [abbreviations](#abbreviations), are at the end.

## Objects

**Live object**:
An instance of one or more object types, which others can find and connect to, such as a lamp or a script. It can represent anything in the system, and apps and flows are composed of them. It is often represented by an object in TypeScript, but the two are not the same: the live object exists once in the system, while many programs can each have a TypeScript object that represents it. Shortened to "object" when the meaning is clear.
_Avoid_: Entity, thing, item

**Object type**:
A named description of what a live object is, such as `device@1` or `lamp@1`. An object can have several at once. Shortened to "type" when the meaning is clear. It can say what people call one and several, such as "Lamp" and "Lamps".
_Avoid_: Class, category, kind

**Instance**:
One concrete object of a type, with an ID and a state of its own. `speech/voice/anna` is an instance of `speech.voice@1`. A [plugin instance](#clients-and-plugins), a harness instance and an agent instance are instances in the same sense. Say what it is an instance of when that is not clear.
_Avoid_: Copy

**Type name**:
The name and version of an object type or a value type, written `name@version`. A type that belongs to a plugin starts with the plugin's name and a dot, as in `hue.lamp@1`. Types without a prefix are shared by everyone.

**Shared type**:
An object type that belongs to no plugin, so that objects from any plugin can have it. F1 itself gives a meaning to a few, such as `notification@1`. The plugins of an app share the others, such as `switchable@1` in a home.
_Avoid_: Built-in type, standard type

**Definition**:
The description of ports and configuration, on a type or on a single object. An object has what its types and its own definition describe together.
_Avoid_: Schema, declaration

**Event handler**:
A function that is given to `onChange`, `onEvent` and the like, and is called each time that something happens. It is one type of callback, which is any function that is given to other code to be called.
_Avoid_: Callback, listener

**Tag**:
A named list of texts on a live object, used to find it, such as room with the value living room. Anything other than the type that is worth finding objects by can be a tag.
_Avoid_: Label, attribute, metadata

**Configuration**:
What a user has decided about a live object, as opposed to its state, which the object reports itself. It is kept even when the object is gone for a while.
_Avoid_: Settings, options, properties

**Address**:
The ID of a live object, or the ID and a path to one part of it.
_Avoid_: URL, reference, key

**Timestamp**:
The moment a value was measured or an event happened, written `ts`. It is not the moment when someone received it.
_Avoid_: Date, time, last changed

**System object**:
A live object that is only there for F1 or a plugin to work, such as a client, a type or a link. Lists leave it out until the user asks. The page calls them "those of F1".
_Avoid_: Internal object, hidden object

**Persistent object**:
A live object that is recreated when Framework1 starts, together with its configuration, because nobody else would recreate it. Its provider decides this. Flows and plugins are examples.
_Avoid_: Saved object, permanent object

**Live query**:
A description of which live objects someone wants to know about. It gives the matches now, and then every change to them, until it is cancelled.
_Avoid_: Search, filter

**Index object**:
An object that holds the matches of a live query, with one property for each match. It exists only while someone uses it.
_Avoid_: Result set, list

**Node**:
The appearance of a live object in a flow, whatever it is, such as a lamp, a toggle or a script. One object can be a node in several flows, or in none.
_Avoid_: Using "node" for the object itself, or only for a [block](#flows)

**Recording**:
Saving the earlier values of a state, or the earlier occurrences of an event, so that they can be read later.
_Avoid_: Logging, archiving

**History**:
What has been recorded of one port. It consists of entries.
_Avoid_: Log, trend, archive

**Entry**:
One change of a state, or one occurrence of an event, in the history of a port. A compacted entry stands for all of those in a period.
_Avoid_: Sample, data point, record

**Gap**:
A period in the history of a port in which F1 could not know the value.
_Avoid_: Hole, missing data

**Backfill**:
What the owner of an output knows of it from a time that F1 has not recorded. F1 asks for it and fills its own history with it.
_Avoid_: Import, earlier history

**Retention policy**:
How recorded entries of one type of value, such as numbers, are compacted and deleted as they get older.
_Avoid_: Recording policy, retention rule, profile

**Saved view**:
A selection of outputs and a period in the history, saved under a name so that it can be opened again. Always with the word "saved", since a [view](#clients-and-plugins) alone is something else. Only the page of History itself calls them "Views".
_Avoid_: Bookmark, preset, chart

## Ports

**Port**:
An input or an output of a live object. Every port has a port type and carries data of a value type.
_Avoid_: Property, pin, endpoint

**Port type**:
How a port behaves: state, event, call or stream.
_Avoid_: Kind

**Value group**:
What the values of an output are in broad terms: number, boolean, choice, text, event or other. The history decides by it how values are kept. A value type is exact, such as `number@1`. The page calls the group "Type of value".
_Avoid_: Kind, value type

**Port role**:
What a port is to its object: an input, an output or a call. An event is an output.
_Avoid_: Port type, side, direction

**Value type**:
A named description of the data a port carries, such as `number@1`, `boolean@1` or `string@1`.
_Avoid_: Data type, format

**Debug port**:
A port that is only for finding out what goes on inside F1 or a plugin. Its name begins with an underscore, such as `_traffic`.
_Avoid_: Hidden port, private port, internal port

**State**:
A port type that always has a current value. The state of a tape deck is for example stopped, starting, playing or stopping.
_Avoid_: Variable, attribute

**Error**:
What is wrong with a live object right now. It is a state that every object has, and it is empty when nothing is wrong.
_Avoid_: Problem, fault, alarm

**Event**:
A port type for something that happens at a moment. It can carry data but has no current value. A tape deck has for example the events started, paused and stopped.
_Avoid_: Message, signal, trigger

**On-demand value**:
The value of a state that is sent only while someone subscribes to it, because it changes very often. The producer of the object decides this.
_Avoid_: Fast value, lazy value

**Call**:
A request made to a live object, which can return a result. As a port, it is an input: something others can ask the object to do.
_Avoid_: Callee, method, command, action

**Outgoing call**:
An output through which a live object makes calls to another object.
_Avoid_: Call-out, caller

**Stream input**:
A port through which a live object receives continuous data, such as audio, video or telemetry.
_Avoid_: Sink, consumer

**Stream output**:
A port through which a live object delivers continuous data. A camera has for example a stream output for video.
_Avoid_: Source, feed, channel

**Link**:
A connection from an output of one live object to an input of another. It is a live object itself.
_Avoid_: Connection, wire, edge

**Loop**:
Objects that are linked so that data can come back to where it began. An "endless loop" is something else: code in a script that never finishes.
_Avoid_: Ring, cycle, circle

## Flows

**Flow**:
A live object that holds a [flow graph](#flows) of nodes and links, and runs it on the server.
_Avoid_: Program, automation, rule

**Flow graph**:
Which nodes a flow has, where they are, what their settings are and how they are linked. A flow can have two: the one that runs and the draft. Always with the word "flow", since a graph alone is a plotted curve, such as in the block Graph. Exported files call it `drawing`.
_Avoid_: Drawing, layout, diagram, canvas

**Draft**:
The flow graph that is being edited. It changes nothing that runs.
_Avoid_: Working copy, unsaved changes

**Deploy**:
To let the draft of a flow run in place of the flow graph that ran before.
_Avoid_: Save, publish, activate

**Tree of flows**:
How the user has organised the flows: folders with flows and other folders in them.
_Avoid_: List of flows, flow library

**Folder**:
A place in a tree that the user organises, such as the [tree of flows](#flows) or that of the saved views or the dashboards, with those and other folders in it. It only organises, and does nothing to what is in it.
_Avoid_: Heading, group, category

**Category**:
What a type of block is listed under in the flow editor, such as Logic or Time. Its provider decides it.
_Avoid_: Folder, group, kind

**Block**:
What a flow makes itself, such as a toggle, a delay or a script. It is a node in the flow like everything else there, but its object exists only because the flow has it. A lamp is not a block.
_Avoid_: Own node, operator, function, component, module

**Built-in block**:
A block that comes with F1, such as a toggle or a delay.
_Avoid_: Ready-made block

**Script**:
A block whose ports and code the user writes.
_Avoid_: Function, function node, code node

**Script type**:
A script that a user has made available to all flows. It has versions, and a version never changes.
_Avoid_: Custom node, script template, shared script

**Default value**:
What an input has while nobody has set it. For an input of a block, the user writes it, and it is used while nothing is linked to the input. A field of the configuration has one too, which its author gives.
_Avoid_: Fixed value, constant, parameter

**Export**, **Import**:
To save flows and script types as a file, and to make new flows and script types from one. The file also describes the devices that the flows use.
_Avoid_: Backup for a single flow, download, upload, load

**Replace**:
To show another object in a node in place of the one that it had. The links of the node follow to the ports of the new one.
_Avoid_: Swap, map, remap, reassign

**Lifecycle hook**:
A function in a script that F1 runs at a certain moment: `setup` when the flow starts, and `cleanup` when it stops.
_Avoid_: Callback, handler

**Script-local value**:
A variable at the top level of a script, which its functions share. It is reinitialized each time the flow starts.
_Avoid_: Global, shared value

**Block setting**:
What the user has decided about a block. It is a part of the flow graph, so it takes effect when the flow is deployed, unlike configuration.
_Avoid_: Configuration, option, parameter

**Flow engine**:
The plugin server that runs the flows.
_Avoid_: Runtime, executor

**Flow editor**:
The view in which flows are drawn and followed.
_Avoid_: Canvas, designer

## Speech

**Voice**:
How somebody sounds, made from a short recording and the text that is said in it. Every model that speaks can use it.
_Avoid_: Clone, profile, speaker

**Snippet**:
A text that is saved together with how it is said: the model, the voice, the language and the style.
_Avoid_: Phrase, template, preset

**Style**:
A few words about how something is said, such as "cheerful". Not every model follows it.
_Avoid_: Emotion, prompt

**Text to speech**:
An object that says the texts that it is given, one after the other. An agent refers to one, which says how it sounds.
_Avoid_: Synthesizer, speaker

**Speech to text**:
An object that receives audio and emits what was said in it.
_Avoid_: Transcriber, recognizer, listener

## Audio

**Browser with audio**:
The microphone and the speaker of one browser, as an object. It is a device: what is linked to it is about that browser only.
_Avoid_: Speaker, sound card

**Push to talk**:
The microphone is only on while a button is held.
_Avoid_: Hold to talk

**Global push to talk**:
A router with one button for all browsers. It gives the microphone of the browser that is talking, and plays the reply in the same browser.
_Avoid_: Intercom, broadcast

**Speaker group**:
A fan-out of audio to several browsers. "All browsers" is one that is always there.
_Avoid_: Zone, room, broadcast

**Player**:
An object that plays an audio file or a URL, such as internet radio.
_Avoid_: Jukebox, media source

**Priority**:
Which of the inputs `audio`, `announcement` and `alarm` something is played on. An announcement lowers audio, and an alarm mutes both.
_Avoid_: Channel, level

## Agents

The plugins `orchestrator`, `pi` and `simple-harness` have them. An AI program outside F1 that uses it through MCP is an external agent.

**Harness type**:
A program that can run agents, such as Pi. Each has a plugin.
_Avoid_: Runner, engine, provider

**Harness instance**:
A harness that runs, with one agent instance in it.
_Avoid_: Instance alone, when it is not clear what it is an instance of

**Agent definition**:
What an agent is to be: its role, instructions, models, permission mode and tools of F1. It can be used in many teams.
_Avoid_: Template, profile, persona

**Agent instance**:
A lasting member with a name, such as Developer 1. "Agent" alone means this one.
_Avoid_: Bot, worker, assistant

**Member**:
What the orchestrator saves of an agent, so that it is the same one after a restart or with another harness. On the page it is simply the agent.
_Avoid_: User, participant

**Team definition**:
The graph of a team: its agents, each with its agent definition, who may give work to whom, and the columns of its board. A team keeps the graph that it was made with until somebody updates it.

**Team instance**:
A team that works on a project. "Team" alone means this one.
_Avoid_: Crew, swarm

**Project**:
What a team works on: a folder with a Git repo.
_Avoid_: Workspace, repo

**User request**:
What a person asks a team for, in their own words. It is refined into tasks.
_Avoid_: Task, ticket, prompt

**Task**:
A piece of work that an agent can do, with a description, a column and a result.
_Avoid_: Ticket, issue

**Job**:
What an agent can have to do, when it does not matter which of the two it is: a task or a user request. On the page it is always called what it is.
_Avoid_: Assignment, work item

**Session**:
One conversation of an agent, about one task.
_Avoid_: Thread, chat

**Entry**:
Something that has happened in a session: a message, a request to a model, the use of a tool, or a question.
_Avoid_: Event, which is a port type, and step

**Question**:
What an agent waits for a person to answer: a permission, or a choice.
_Avoid_: Approval, which lets in a client

**Permission mode**:
What an agent does without asking: Plan, Manual or Accept edits.

## Clients and plugins

**App**:
What F1 is used for in one place, such as Home 1. It is a folder in `apps/` that says what it is called, what it looks like and which plugins it has. What one opens in a browser is the page of the app, and an app on a phone is that page.
_Avoid_: Application, product, home (for apps in general)

**Model provider**:
A program or a service that has AI models and answers requests to them, such as Unsloth. It is an object with an address and a key. Always with the word "model".
_Avoid_: Provider alone, program with models, backend

**Generic plugin**:
A plugin that fits any app, such as the Explorer. One that belongs to an app is in the folder of that app.
_Avoid_: Built-in plugin, standard plugin

**Client**:
A running program or device that is connected to Framework1 through its protocol, such as a browser tab, a plugin server or an ESP32.
_Avoid_: Peer, connection

**Protected**:
Said of an object with the tag `protected`. The roles Guest and Agent have a rule that gives them only Read on it. It is an ordinary tag, and an administrator can change the rules.
_Avoid_: Locked, blocked

**Scope**:
What decides how long subscriptions live. Every subscription belongs to a scope, such as that of a UI component or a script, and is cancelled when the scope is closed.
_Avoid_: Session, context, service

**Approval**:
A user's permission for a client to use Framework1 under a certain name. Without it, a client can only ask for one.
_Avoid_: Registration, pairing, login

**Refused**:
What an administrator has done to a client that waited for approval. It cannot ask again until an administrator lets it. A client that has been approved is disabled, or its approval is revoked, instead.
_Avoid_: Blocked, denied, rejected, banned

**Disabled**:
Kept from doing anything by an administrator until it is enabled again. A disabled client keeps its approval, a disabled plugin stays installed, and a disabled flow keeps its flow graph.
_Avoid_: Blocked, banned, paused, inactive

**Revoke**:
To take back an approval for good. The client is forgotten, and must ask again like a new one. The page calls it "Remove", which users understand.
_Avoid_: Withdraw, delete

**Administrator**:
A client with the role Administrator, which may do everything, such as approve clients, give them roles and add plugins. The role cannot be changed or removed.
_Avoid_: Superuser, root

**Role**:
What a client is, such as guest, developer or administrator. It has a base level and access rules, and administrators define it. A client has one role.
_Avoid_: Group, profile

**Access rule**:
A part of a role that gives an access level for an object type, a tag or a single object.
_Avoid_: Permission, ACL entry

**Access level**:
How much a role may do with an object: none, read, use, change or administer. Each includes those before it.
_Avoid_: Right, privilege

**Administrator code**:
A code that approves a waiting client and makes it an administrator. It is made with a command on the computer where Framework1 runs, and works once.
_Avoid_: Password, PIN, token

**Backup**:
A file with what Framework1 has saved at a certain time, either everything but history, or the history. It can be restored.
_Avoid_: Snapshot, dump, export

**New version**:
A version of the app, with the framework in it, that is committed in the folder that it runs from, after it was started. An administrator restarts the app with it from the page.
_Avoid_: Release, upgrade, patch

**Notification**:
A message to people, such as that a battery is low. It is current until it is closed or its cause is gone, and is then in the notification log.
_Avoid_: Message, alert, toast

**Severity**:
How serious a notification is: information, warning or alarm. In code and saved data, a notification has it in `level`.
_Avoid_: Level (see [access level](#clients-and-plugins)), priority

**Source**:
What notifications come from, such as one flow. An administrator can disable it, and choose its severity and recipients.
_Avoid_: Channel, sender

**Acknowledge**:
To close an alarm, which says that somebody has seen it. An alarm stays until then, also when its cause is gone.
_Avoid_: Confirm, dismiss

**Popup**:
A notification that is shown on the page when it comes, in the corner that the user has chosen.
_Avoid_: Toast, snackbar

**Notification log**:
The notifications that are not current any more, with when each one ended, and who closed it.
_Avoid_: Earlier ones, history

**Notification center**:
The plugin that shows the current notifications, the notification log and the sources.
_Avoid_: Inbox

**Admin plugin**:
The plugin in which an administrator approves, disables and revokes clients, disables plugins, and handles backups.
_Avoid_: Management view

**Plugin**:
An installable package that adds parts to Framework1, such as types, objects, a plugin server, nodes and UI.
_Avoid_: Extension, module, add-on

**Server**:
The program that runs Framework1 itself. The word alone never means a part of a plugin.
_Avoid_: Backend, host

**Hub**:
The part of the server that all clients connect to. It carries messages, subscriptions, calls and streams between them, and decides what each client may do. It neither starts nor restarts anything.
_Avoid_: Broker, bus, router (that is for audio)

**Supervisor**:
The process that starts the server, and starts it again with a new version when the server asks for it. It is still there when the server has failed, so it keeps the log.
_Avoid_: Monitor, watchdog, launcher

**Updater**:
The container beside F1 that downloads a new version and starts F1 with it. It is only there in Docker.
_Avoid_: Installer

**Log**:
What the server, the plugin servers and an update write to stdout and stderr, as lines with a time and a source.
_Avoid_: Console, journal, history

**Plugin server**:
The part of a plugin that runs in its own process, connects as a client and owns live objects.
_Avoid_: Server, program, backend

**Template**:
A named component with slots that one plugin provides and other plugins can fill, such as `flow.node@1`. In full: a template with slots. The `<template>` in Vue code is always called a Vue template, and what a new plugin is made from is a plugin template.
_Avoid_: Frame, layout, skeleton

**Manifest**:
`f1-plugin.json` in the folder of a plugin, which says what the plugin is called, what it does and where its parts are. F1 reads it without running any of the plugin.
_Avoid_: Description file, descriptor

**Available plugin**:
A plugin that F1 has found and does not use. None of its code has run. It is used from when an administrator adds it, or because the app has approved it, until it is removed.
_Avoid_: Uninstalled plugin

**Plugin instance**:
An instance of a plugin, with a process, a name, objects and a configuration of its own. The first one has the name of the plugin, and most plugins have no other. All have the types and the UI of the plugin.
_Avoid_: Copy, connection

**Missing plugin**:
A plugin that is used, but whose folder is gone. What it has saved is kept, and it goes on when the folder is back. One that is removed is not missing.

**Plugin template**:
The plugin in `plugins/plugin-template`, which one copies to begin a new plugin. It works as it is, with made-up objects that show everything that a plugin can have. It is not a template with slots, and is always called by both words.
_Avoid_: Demo, demo plugin, example plugin

**Main frame**:
What is always on the page whichever plugin is shown: the top bar, the sidebar, the panels and the footer. Plugins place their UI in it. F1 has one, and an app can have another.
_Avoid_: Shell, layout, workbench

**Page loader**:
The program that starts in the browser and is the same for all apps. It connects, handles the approval of the browser, loads the UI of the plugins, and shows the main frame.
_Avoid_: Shell, bootstrap, host page

**View**:
What a plugin shows in the main frame when its entry in the sidebar is selected.
_Avoid_: Page, screen, tab

**Dashboard**:
A page that a user has put together from cards.
_Avoid_: Panel, overview, home page

**Aspect ratio**:
The width and the height of a screen to each other, such as 16:10, which a dashboard is made for. Its orientation is landscape or portrait, and its resolution is something else. A saved dashboard has both in `format`, such as `10:16`.
_Avoid_: Format, resolution, lying, upright

**Card**:
One thing on a dashboard, such as a device with its controls, a value, a saved view or a heading.
_Avoid_: Widget, tile, block

**Group**:
A card that finds its objects by itself, such as all lamps in a room, and shows each as a small card.
_Avoid_: Folder, section, dynamic card

**Page link**:
A card that is a button to another dashboard or page. A link alone is something else: it carries data between ports.
_Avoid_: Link, shortcut, navigation button

**Explorer**:
The plugin in which everything that exists in Framework1 can be found and looked at, and how it is connected.
_Avoid_: Browser, inspector, object list

**Architecture view**:
The part of the Explorer that draws which clients use the objects of which others.
_Avoid_: Diagram, network map, topology

**Property editor**:
The part of the Explorer where the configuration of a live object is viewed and changed. The flow editor shows it too.
_Avoid_: Property inspector, property panel

**Plugin SDK**:
A small package that a plugin publishes so that other plugins can build on it without depending on the plugin itself.
_Avoid_: API package, library

**Node UI**:
What a plugin shows inside a node in a flow. It fills the slots of a standard node.
_Avoid_: Node view, node template

**Object UI**:
What a plugin provides for viewing and configuring a live object, wherever the object is shown.
_Avoid_: Property panel, inspector

**Default UI**:
How an object is shown when no plugin has said anything about it. The user can always choose it.
_Avoid_: Generic look, fallback

**Value renderer**:
What a plugin says about how the values of one of its value types are set and written, wherever they are shown.
_Avoid_: Value look, editor, formatter

**Fill**:
What a plugin gives F1 to say that a component of it fills a template, for objects with a certain type.
_Avoid_: Extension, registration

**Owner**:
The client that announced a live object. It is recognised by name, so it is still the owner after a restart.
_Avoid_: Provider, host

## Words on the page

What a user reads, where it differs from the code or could be said in several ways.

| On the page | Is | Not |
| --- | --- | --- |
| **true**, **false** | The two values of `boolean@1`, as in the code. The type is called "Boolean" | On, off, yes, no |
| **On** | The name of a port that says whether something is on, such as that of a lamp. Its value is true or false | |
| **Turn on**, **Turn off** | Names of calls | Switch on, activate |
| **Disable**, **Enable** | What is done to a client, a plugin or a flow. See [disabled](#clients-and-plugins) | Turn off, pause, deactivate |
| **Remove** | To take something away for good | Delete, except for recorded history |
| **Runs**, **Stopped**, **Disabled**, **Not deployed** | How a flow is. It has stopped when something went wrong, and is disabled when a user wanted it | Active, inactive |
| **Online**, **Offline** | Whether the owner of an object is connected | Available, alive |
| **Colour** | British spelling in texts. The code says `color`, as CSS does | |

## Abbreviations

Only these are used. Everything else is written in full, also in code.

| Short | Long |
| --- | --- |
| **F1** | Framework1 |
| **ADR** | Architecture decision record: a document in `docs/decisions` |
| **AI** | Artificial intelligence |
| **Core DB** | The core database: the part of F1 that keeps all live objects |
| **ID** | Identifier: the text that a live object is found by. `id` in code |
| **JSON** | JavaScript Object Notation. "Plain data" on the page |
| **SDK** | Software development kit: what a plugin is built with |
| **STT** | [Speech to text](#speech) |
| **TTS** | [Text to speech](#speech) |
| **`ts`** | [Timestamp](#objects), only in code and in the protocol |
| **UI** | User interface |
