# 05: Remove the lamp overview and the Lamps plugin

**What to build:** The lamp overview page, the Lamps plugin and its browser test are removed. Nothing in the repo depends on them.

**Blocked by:** 01

**Status:** not started

**Design:** [ADR 0008](../../../../docs/adr/0008-devices-are-the-objects.md)

- [ ] `plugins/lamps` and `apps/server/browser-test/lamps.browser.ts` are removed, with every reference to them
- [ ] The Explorer's Objects, Programs and Architecture parts still work without them
- [ ] `bun test`, `bun run check` and `bun run test:browser` pass
