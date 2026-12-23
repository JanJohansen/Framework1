# 08: Editing the UI of a plugin

**What to build:** A plugin author changes a component while `bun run dev` is running, and sees it at once without losing the state of the page.

**Blocked by:** 07

**Status:** ready-for-agent

**Design:** [compiling](../spec.md#compiling-the-ui-of-plugins), [developing plugins](../../../docs/architecture.md#developing-and-deploying-plugins-separately)

- [ ] Vite serves the UI of the plugins in this repo, and an edit is shown at once
- [ ] The state of the rest of the page is kept
- [ ] There is still one copy of Vue and one connection
- [ ] The finished page works as before
