# 04: Following events and on-demand values

**What to build:** A developer follows what an object sends only on request, and finds its debug ports when they are needed.

**Blocked by:** 03

**Status:** Done

**Design:** [The selected object](../spec.md#the-selected-object), [debug ports](../../../docs/architecture.md#debug-ports)

- [x] Each event and on-demand value has the button "Follow", and nothing is asked of the owner before
- [x] For an event, the panel lists the latest 100 with their times, and says if some were lost
- [x] It ends when the user stops it, when something else is selected, and when the view is closed. The browser test checks at the owner that it has ended
- [x] Ports whose name begins with an underscore are in a section called Debug, which is closed at first, and is there only if the object has such ports
- [x] They are followed like other on-demand values

**Notes:** The events and values are followed by `Subscription`s to `<id>:outputs.<name>` in `ObjectDetails.vue`, and shown by `PortList.vue`. An event is kept up to the latest 100 (`latestEventCount`). A debug port is a name that begins with an underscore (`isDebugName` in `object-details.ts`). The browser test is `apps/server/browser-test/explorer-following.browser.ts`. A panel that is closed unmounts, which ends what it follows, as does leaving the Explorer; the closing of the panel itself is not browser-tested. The message for lost events is not browser-tested either. The phone check is left to the owner.
