# 03: Only what a change affects

**What to build:** `bun run verify` runs the tests that the change can affect, and none for a commit with only documents.

**Blocked by:** 02, since the full suite must run somewhere first

- [x] The affected modules are calculated from the imports, and a change to the core or the SDK affects everything
- [x] Each browser test says which plugins it uses. One that says nothing always runs
- [x] It prints which segments it runs, and why
- [x] `bun run verify speech` runs one segment, and `bun run verify all` runs everything
- [x] `AGENTS.md` has the new rule for what must pass before a commit

## How it works

- **The change** is what differs from the last push: commits, files that are not committed, and new files.
- **`tools/affected.ts`** has the rules, and `tools/modules.ts` reads the imports, which the test of the module borders uses too.
- **An app depends on the SDKs of all plugins,** which alone does not make its browser tests run. They run when a plugin that they name is affected, or when the app itself changes.
- **What F1 cannot place affects everything,** such as a file in a new folder. A change to the tools that run the tests does too.
- **Documents, pictures, Docker and the workflows of GitHub** run no tests. All but documents run the type check.
- **A test compares the plugins that a browser test names** with the pages that it opens and the objects that it calls. It does not find every use, such as a text of another plugin. GitHub runs everything after each push, so what is missed is seen there.
- **`bun run verify none` and `bun run verify flow-tree` are gone,** since a name is now a segment. `bun run test:browser flow-tree` runs one browser test.
