# 03: Only what a change affects

**What to build:** `bun run verify` runs the tests that the change can affect, and none for a commit with only documents.

**Blocked by:** 02, since the full suite must run somewhere first

- [ ] The affected modules are calculated from the imports, and a change to the core or the SDK affects everything
- [ ] Each browser test says which plugins it uses. One that says nothing always runs
- [ ] It prints which segments it runs, and why
- [ ] `bun run verify speech` runs one segment, and `bun run verify all` runs everything
- [ ] `AGENTS.md` has the new rule for what must pass before a commit
