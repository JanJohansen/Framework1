# 04: Following events and on-demand values

**What to build:** A developer follows what an object sends only on request, and finds its debug ports when they are needed.

**Blocked by:** 03

**Status:** not started

**Design:** [The selected object](../spec.md#the-selected-object), [debug ports](../../../docs/architecture.md#debug-ports)

- [ ] Each event and on-demand value has the button "Follow", and nothing is asked of the owner before
- [ ] For an event, the panel lists the latest 100 with their times, and says if some were lost
- [ ] It ends when the user stops it, when something else is selected, and when the view is closed. The browser test checks at the owner that it has ended
- [ ] Ports whose name begins with an underscore are in a section called Debug, which is closed at first, and is there only if the object has such ports
- [ ] They are followed like other on-demand values
