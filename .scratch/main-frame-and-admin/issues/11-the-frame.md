# 11: The frame

**What to build:** The page gets the frame of version D: a top bar, a navigation column, the view and a footer. The user chooses a view, and the browser remembers it.

**Blocked by:** 07

**Status:** ready-for-agent

**Design:** [main frame](../../../docs/main-frame.md), [the spec](../spec.md#the-frame)

- [ ] The layout and the dark colours are those of version D
- [ ] Entries are sorted by title, and a plugin can ask to be at the bottom. Without anything remembered, the first is shown
- [ ] The address is `#/<plugin>/<rest>`. A view gets the rest as a property and changes it with a function of the SDK. The back button works
- [ ] A view that is closed is removed, and its subscriptions end
- [ ] The names in the navigation can be hidden
- [ ] The browser remembers the last view and whether the names are shown. If it refuses to save, everything still works until the page is closed
- [ ] The footer shows whether the page is connected, trying again, or closed for good, with what the user can do
- [ ] On a narrow screen, the navigation is at the bottom
- [ ] Everything can be used with a keyboard
