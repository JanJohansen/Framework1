# 09: What is running

**What to build:** Programs shows every plugin server, browser and device, and what should be running but is not.

**Blocked by:** 02, 08

**Status:** not started

**Design:** [Programs](../spec.md#programs), [what F1 tells about its clients](../spec.md#what-f1-tells-about-its-clients)

- [ ] `client@1` has the output `kind`: `plugin`, `browser` or `device`. It is saved, and gives no access
- [ ] `plugin@1` has the output `server`, which says whether the plugin has a plugin server. Only F1 can set it
- [ ] The toolbar changes between the parts. The part is in the web address, and what is selected stays selected. An address with only the ID of an object opens Objects
- [ ] F1 is a bar, with cards below it in three groups. A card shows how many objects the program owns, and how many subscriptions it has
- [ ] A plugin whose process should run but does not is clearly marked, with its error. A plugin with only UI has no card
- [ ] A switch shows those that are not connected, disabled plugins among them. Clients that wait for approval are not shown
- [ ] A selected program is shown in the right panel, with its subscriptions and requests, and a button that shows what it owns in Objects
- [ ] There is no left panel
- [ ] It can be used with a keyboard and on a phone
