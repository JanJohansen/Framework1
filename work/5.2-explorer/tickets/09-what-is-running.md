# 09: What is running

**What to build:** Programs shows every plugin server, browser and device, and what should be running but is not.

**Blocked by:** 02, 08

**Status:** Done, except the check by hand on a phone and with a keyboard, which the owner does

**Design:** [Programs](../spec.md#programs), [what F1 tells about its clients](../spec.md#what-f1-tells-about-its-clients)

- [x] `client@1` has the output `kind`: `plugin`, `browser` or `device`. It is saved, and gives no access
- [x] `plugin@1` has the output `server`, which says whether the plugin has a plugin server. Only F1 can set it
- [x] The toolbar changes between the parts. The part is in the web address, and what is selected stays selected. An address with only the ID of an object opens Objects
- [x] F1 is a bar, with cards below it in three groups. A card shows how many objects the program owns, and how many subscriptions it has
- [x] A plugin whose process should run but does not is clearly marked, with its error. A plugin with only UI has no card
- [x] A switch shows those that are not connected, disabled plugins among them. Clients that wait for approval are not shown
- [x] A selected program is shown in the right panel, with its subscriptions and requests, and a button that shows what it owns in Objects
- [x] There is no left panel
- [ ] It can be used with a keyboard and on a phone. The parts are buttons and the cards are buttons, but the keyboard and the phone are not checked; the owner does that

**Notes:** The hub decides `kind` when a client greets (`clients.ts`). A connection from a browser is known by its `Origin` header (`fromBrowser` in `hub.ts`), an installed plugin by its name, and anything else is a device. `server` is set by `announcePlugins` from `hasServer`, which `startPlugins` takes from the plugin's server file. Tests: `packages/test-hub/test/who-runs.test.ts`. The rules of the cards are plain functions in `plugins/explorer/src/ui/programs.ts` (tests in `plugins/explorer/test/programs.test.ts`), and the web address is read by `location.ts` (tests in `location.test.ts`). Programs subscribes to the clients and plugins only while it is open (`use-programs.ts`), and the parts are in `ExplorerView.vue`, `ProgramCards.vue` and `ProgramDetails.vue`. A plugin with a server that is not connected is always shown, even when the switch is off, since that is what the page is for. The browser test is `apps/server/browser-test/explorer-programs.browser.ts`. Architecture is not in the toolbar yet; ticket 11 adds it.
