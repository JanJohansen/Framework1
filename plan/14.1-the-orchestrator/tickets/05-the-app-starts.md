# 05: The app starts

**What to build:** Agents 1 runs beside Home 1 as [an app of its own](../../../docs/design/orchestrator.md#an-app-of-its-own), still without agents.

**Blocked by:** None

- [x] It starts with one command, on a port and with a data folder of its own, while Home 1 runs
- [x] It has its own name, logo and look, and the views of the design are in the navigation, each with an address
- [x] Admin, the Explorer, the history and notifications are there from the start, and the other generic plugins can be added in Admin
- [x] Nothing in it mentions homes
- [x] It has a glossary of its own, with the words of the design
- [x] A browser test starts it, and pictures have been looked at

**As built:** `bun run agents` starts it at `http://localhost:4300`. The first time, `bun run administrator-code apps/orchestrator/src/app.ts` shows the code that lets the browser in. The main frame gives each plugin one entry in the navigation, so the overview, the teams, the debugger and the configuration are buttons at the top of Agents, as in the Explorer.
