# 05: Remove the lamp overview and the Lamps plugin

**What to build:** The lamp overview page, the Lamps plugin and its browser test are removed. Nothing in the repo depends on them.

**Blocked by:** 01

**Status:** done. The Lamps plugin, its page and its browser test are gone. The browser tests that used the lamp view now use the Explorer, the fixture plugins, or the devices of the test home.

**Design:** [ADR 0008](../../../../docs/adr/0008-devices-are-the-objects.md)

- [x] `plugins/lamps` and `apps/server/browser-test/lamps.browser.ts` are removed, with every reference to them
- [x] The Explorer's Objects, Programs and Architecture parts still work without them
- [x] `bun test`, `bun run check` and `bun run test:browser` pass
