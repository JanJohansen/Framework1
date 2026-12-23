# 05: Links between objects

**What to build:** A developer finds the way from one object to those that belong with it.

**Blocked by:** 02, 03

**Status:** Done

**Design:** [The selected object](../spec.md#the-selected-object)

- [x] A type, an owner, and a tag value that is the ID of an object are links
- [x] In the opposite direction, a type lists its objects, a client what it owns, and an object those that have its ID in a tag
- [x] A long list shows the first ones, and a button that shows them all in the table
- [x] The Explorer knows nothing about Home Assistant, and yet leads from a lamp to its device and back
- [x] The back button returns to the object before

**Notes:** Links are worked out in `plugins/explorer/src/ui/links.ts` from the rows of all objects, and tested in `plugins/explorer/test/links.test.ts`. A client's objects link to the client object `client/<name>`, a plugin's to `plugin/<name>`. A list shows the first 10 (`shownLinkCount`), and its button sets the table to those objects, with a line above the table that takes it away (`ExplorerView.vue`). The browser test is `apps/server/browser-test/explorer-links.browser.ts`. Not browser-tested: a type object's own page in the browser (its list is unit-tested).
