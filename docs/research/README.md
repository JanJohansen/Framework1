# Research

Technical questions that have been investigated, with the answers. What is still to be investigated is in the [open questions](../../plan/questions.md#to-investigate).

| # | Investigation | Needed before | How | Status |
| --- | --- | --- | --- | --- |
| 1 | [Vue versions across plugins](#1-vue-versions-across-plugins) | Deciding what the framework SDK contains | Research, then prototype | [Researched](vue-versions-across-plugins.md) and [tried](slots-across-plugins.md). A graph library no longer has to be tried, since the owner wants the [flow editor](../architecture.md#look-of-the-flow-editor) made without one |
| 2 | Loading plugin UI at runtime: how does the page load UI from a plugin that was built separately, both in daily use and during development with Vite? | Deciding what the framework SDK contains | Prototype, together with 1 | Done, [it works](slots-across-plugins.md) |
| 3 | Styling: how do plugins share a common look without their styles affecting each other? | The second part of the framework SDK, before step 5 | Prototype | Done, [plain elements get a common look, and a plugin can leave it](../design/main-frame.md#common-look). Remaining: Firefox and Safari |
| 4 | Indexes and live queries: which design finds the affected queries fast enough, with 1,000 and with 100,000 objects? | Core DB design is agreed | Prototype with measurements | Done, [the design is chosen by measurement](core-db-performance.md) |
| 5 | SQLite: how many changes per second can be saved and recorded without delaying live updates? | Core DB design is agreed | Prototype with measurements | Done, [history needs its own thread](core-db-performance.md#saving), and [compacting does not disturb it](core-db-performance.md#compacting-while-saving). Remaining: a slow disk |
| 6 | Plugin processes: how much memory and start-up time does each one cost, and how is a crashed one restarted? | Protocol design is agreed | Prototype with measurements | Done, [processes are affordable, but a plugin that hangs is not noticed by itself](plugin-processes-and-messages.md). Remaining: Linux, and a slower computer |
| 7 | Small devices: can an ESP32 handle the protocol as planned, with JSON over WebSocket? | Protocol design is agreed | Research | Done, [yes, with small messages](small-devices.md). Remaining: a trial on a real device |
| 9 | Home Assistant: how do its entities, devices and areas map to objects, types, ports and tags, and how are changes received? | First working slice | Research, then a trial against the real server, reading only | Done, [the rules fit a real installation](home-assistant.md#trial) |
| 8 | Vue subscriptions: what ends a subscription when a component is gone? | The scopes of the framework SDK | Prototype | Done, [the cleanup of Vue itself does, and a weak reference does not](vue-subscriptions.md) |
| 12 | The history of Home Assistant: what does it keep, how long, and can it be fetched without disturbing it? | Part 8.4 | Research, then a trial against the real server, reading only | Done, [yes, in small pieces](home-assistant.md#history) |
| 10 | Code editor: which library should show and check the code of a script, Monaco or CodeMirror? | Step 7 | Research and a trial | Done, [both work, and Monaco is recommended](code-editor.md) |
| 11 | TeamSpeak 3: what can be read from a server, and is a login needed? | Part 8.6 | Research, then a trial on the server of the owner, reading only | [Done](teamspeak.md). With a login for ServerQuery everything can be read, and a guest sees nothing as the server is set up |
| 13 | Agent harnesses: how can another program start, follow and control Pi, Claude Code and Copilot? | The orchestrator | Research, and then a trial | [Researched](agent-harnesses.md), and to be tried |
| 14 | Speech: which languages do the speech models of the owner know, and what do they need? | Speech in the orchestrator | Research, and then a trial | [Researched](speech-models.md), and to be tried |
| 15 | How can an agent be kept in its folder without Docker? | The orchestrator | Research, and a trial | [Done](fencing-agents.md): a guard in the harness is enough while a person is asked about commands. Remaining, if commands are to run without asking: a trial of a fence held by the operating system |
| 16 | UI libraries: what is wrong with how F1 looks today, and which libraries are worth trying? | The new UI | Research, and then a prototype with real pages | [Researched](ui-libraries.md), and to be tried |

## 1. Vue versions across plugins

**The problem.** The flow editor offers slots, and plugins fill them with their own Vue components. Plugins are developed separately, so one may be built with an older version of Vue than the flow editor uses, and another with a newer one.

**Result of the research.** The [report](vue-versions-across-plugins.md) recommends A as the normal case, with B for a plugin that cannot follow the version rule. The rule is that a plugin is built with the same major version of Vue as the page, and with the same or an older minor version. This is now decided in [ADR 0003](../decisions/0003-plugins-extend-ui-with-vue-slots.md).

**Result of the prototype.** A [works](slots-across-plugins.md) with plugins built with Vue 3.4 and 3.6 on a page with 3.5. The greatest uncertainty, live updates when the page and the plugin each have their own Vite server, turned out to be solvable with a small addition to the Vite setup.

**Possible solutions**

| Solution | Advantage | Expected drawback |
| --- | --- | --- |
| A. Everyone shares the one copy of Vue that the page provides | Components work together directly, and the page stays small | A plugin must work with the version of the page, not the one it was built with |
| B. Each plugin brings its own Vue and gets an empty area of the page to fill | Any version works, even another UI framework | More to download, and no direct use of Vue features across the border |
| C. Plugins deliver web components, a browser standard | Independent of the version, with a standard border | Slots, styling and passing data work differently from normal Vue |
| D. Each plugin UI runs in an iframe | The strongest separation | Slow and awkward with many nodes on the screen |

A and B can be combined: A as the normal case, and B for a plugin that cannot use the version of the page.

The report answers the questions about compatibility and lists [what a prototype must still show](vue-versions-across-plugins.md#what-a-prototype-must-still-show).

**What it may change.** What the SDK contains, whether the SDK decides the version of Vue, and how the UI part of a plugin is built.
