# Investigations

Technical questions that need facts or a trial before we can decide. Questions that only need a decision are in the [open questions](architecture.md#open-questions).

When one is finished, its answer is recorded where it belongs (the architecture document or an ADR), and the status here links to it.

| # | Investigation | Needed before | How | Status |
| --- | --- | --- | --- | --- |
| 1 | [Vue versions across plugins](#1-vue-versions-across-plugins) | Deciding what the framework SDK contains | Research, then prototype | Research under way |
| 2 | Loading plugin UI at runtime: how does the page load UI from a plugin that was built separately, both in daily use and during development with Vite? | Deciding what the framework SDK contains | Prototype, together with 1 | Not started |
| 3 | Styling: how do plugins share a common look without their styles affecting each other? | Deciding what the framework SDK contains | Prototype, together with 1 | Not started |
| 4 | Indexes and live queries: which design finds the affected queries fast enough, with 1,000 and with 100,000 objects? | Core DB design is agreed | Prototype with measurements | Not started |
| 5 | SQLite: how many changes per second can be saved and recorded without delaying live updates? | Core DB design is agreed | Prototype with measurements | Not started |
| 6 | Plugin processes: how much memory and start-up time does each one cost, and how is a crashed one restarted? | Protocol design is agreed | Prototype with measurements | Not started |
| 7 | Small devices: can an ESP32 handle the protocol as planned, with JSON over WebSocket? | Protocol design is agreed | Research | Not started |
| 8 | Node code: how is one faulty node prevented from stopping other flows? | Flow engine design is agreed | Research, then prototype | Not started |

## 1. Vue versions across plugins

**The problem.** The flow editor offers slots, and plugins fill them with their own Vue components. Plugins are developed separately, so one may be built with an older version of Vue than the flow editor uses, and another with a newer one.

**Possible solutions**

| Solution | Advantage | Expected drawback |
| --- | --- | --- |
| A. Everyone shares the one copy of Vue that the page provides | Components work together directly, and the page stays small | A plugin must work with the version of the page, not the one it was built with |
| B. Each plugin brings its own Vue and gets an empty area of the page to fill | Any version works, even another UI framework | More to download, and no direct use of Vue features across the border |
| C. Plugins deliver web components, a browser standard | Independent of the version, with a standard border | Slots, styling and passing data work differently from normal Vue |
| D. Each plugin UI runs in an iframe | The strongest separation | Slow and awkward with many nodes on the screen |

A and B can be combined: A as the normal case, and B for a plugin that cannot use the version of the page.

**Questions to answer**

- [ ] What does Vue promise about compatibility between patch, minor and major versions, for components that are already compiled?
- [ ] What breaks in practice with A when a plugin was built with an older version than the page? And with a newer one?
- [ ] What breaks if two copies of Vue meet by accident in the same component tree? Can the SDK detect it and give a clear error?
- [ ] Can a plugin state which Vue versions it supports, so that the page can refuse it or choose B?
- [ ] Do other libraries that a plugin uses, such as a graph library or a code editor, cause the same problem?
- [ ] What does B cost with 200 nodes on the screen?
- [ ] What happens to all existing plugins when the page one day moves to a new major version of Vue?

**Suggested trial.** A page with one slot and three small plugins: one built with the same Vue version as the page, one with an older version and one with a newer. Each shows a live value and uses a slot. Try A first, then B for whatever fails.

**What it may change.** What the SDK contains, whether the SDK decides the version of Vue, and how the UI part of a plugin is built.
