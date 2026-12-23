# 06: Lamps on a page

**What to build:** The owner of the project starts F1 with one command, opens a page and sees their own lamps change as they happen. This is the first time everything runs together.

**Blocked by:** 02, 04, 05

**Status:** ready-for-agent

**Design:** [Vue in the SDK](../../../docs/framework-sdk.md#in-vue), [folders](../../../docs/architecture.md#proposed-folders), [where a plugin runs](../../../docs/architecture.md#where-a-plugin-runs)

- [ ] `bun start` starts F1 for daily use. It builds the page first if needed, and serves it without Vite
- [ ] `bun run dev` starts F1 for development, with Vite. The page updates while it is edited
- [ ] F1 starts the Home Assistant plugin in a process of its own and gives it address, name and secret. No plugin process is left when F1 stops
- [ ] The installed plugin is an object, `plugin/home-assistant`, owned by F1
- [ ] The page lists all objects with `light@1` by room and then by name, with those without a room last. It shows the name, whether the lamp is on, its brightness and its `error`
- [ ] A lamp without a value is shown as unknown and not as off
- [ ] The page updates by itself, also when a lamp is added or removed
- [ ] `useF1` gives each component a scope that Vue closes. It says clearly if it is called in the wrong place. This is tested with small components in Vue's own renderer, without a browser
- [ ] The import for Vue is separate, so a plugin server does not load Vue
- [ ] **The server accepts connections only from its own computer**, because clients are not approved until ticket 07. A page from another website cannot connect through the browser either
- [ ] The new dependencies are `vue`, `vite`, `@vitejs/plugin-vue` and `vue-tsc`. The type check covers Vue files
- [ ] The owner has seen their own lamps on the page
