# 06: Lamps on a page

**What to build:** The owner of the project starts F1 with one command, opens a page and sees their own lamps change as they happen. This is the first time everything runs together.

**Blocked by:** 02, 04, 05

**Status:** in-progress

**Design:** [Vue in the SDK](../../../docs/framework-sdk.md#in-vue), [folders](../../../docs/architecture.md#proposed-folders), [where a plugin runs](../../../docs/architecture.md#where-a-plugin-runs)

- [x] `bun start` starts F1 for daily use. It builds the page first if needed, and serves it without Vite
- [x] `bun run dev` starts F1 for development, with Vite. The page updates while it is edited
- [x] F1 starts the Home Assistant plugin in a process of its own and gives it address, name and secret. No plugin process is left when F1 stops
- [x] The installed plugin is an object, `plugin/home-assistant`, owned by F1
- [x] The page lists all objects with `light@1` by room and then by name, with those without a room last. It shows the name, whether the lamp is on, its brightness and its `error`
- [x] A lamp without a value is shown as unknown and not as off
- [x] The page updates by itself, also when a lamp is added or removed
- [x] `useF1` gives each component a scope that Vue closes. It says clearly if it is called in the wrong place. This is tested with small components in Vue's own renderer, without a browser
- [x] The import for Vue is separate, so a plugin server does not load Vue
- [x] **The server accepts connections only from its own computer**, because clients are not approved until ticket 07. A page from another website cannot connect through the browser either
- [x] The new dependencies are `vue`, `vite`, `@vitejs/plugin-vue` and `vue-tsc`. The type check covers Vue files
- [ ] The owner has seen their own lamps on the page

## Comments

Built 2026-12-23. The tests are `vue` and `connecting` in `packages/test-hub/test`, `server` in `apps/server/test`, `program` in `plugins/home-assistant/test` and `rooms` in `apps/web/test`.

**What is left:** the owner looks at the page. Run `bun start` and open `http://localhost:4100`.

Both commands were also tried by hand in Edge with a made-up Home Assistant: lamps changed, appeared and disappeared on the page, an edit to the page was shown at once with `bun run dev`, and no process was left. With the real installation, `bun start` announced 35 lamps, and the token was not in the output.

Settled while building, and recorded in the design documents:

- `provideF1(app, client)` gives the connection of the page to its components. The design only had `useF1`.
- The page and the hub have the same address. The port is 4100, or `F1_PORT`.

To know in later tickets:

- **07:** clients send their secret, but the hub does not look at it yet. Any program on the computer can therefore use any name, also that of a plugin.
- **07:** the rule for which pages may connect only knows the names of the computer itself, in `packages/core/src/origin.ts`. It must also accept the address that other devices in the home use.
- **08 and 09:** a plugin that ends is reported in the console, and not started again. Its objects stay as they were, and still look online. The page does not notice a lost connection yet.
- That no process is left when F1 is killed was only tried on Windows. The test will show whether it holds elsewhere.
