# 11: The frame

**What to build:** The page gets the frame of version D: a top bar, a navigation column, the view and a footer. The user chooses a view, and the browser remembers it.

**Blocked by:** 07

**Status:** done

**Design:** [main frame](../../../docs/main-frame.md), [the spec](../spec.md#the-frame)

- [x] The layout and the dark colours are those of version D
- [x] Entries are sorted by title, and a plugin can ask to be at the bottom. Without anything remembered, the first is shown
- [x] The address is `#/<plugin>/<rest>`. A view gets the rest as a property and changes it with a function of the SDK. The back button works
- [x] A view that is closed is removed, and its subscriptions end
- [x] The names in the navigation can be hidden
- [x] The browser remembers the last view and whether the names are shown. If it refuses to save, everything still works until the page is closed
- [x] The footer shows whether the page is connected, trying again, or closed for good, with what the user can do
- [x] On a narrow screen, the navigation is at the bottom
- [x] Everything can be used with a keyboard

## Comments

Built 2026-12-23. The part `frame` of the browser test has three made-up plugins next to the lamps, and tries all of the list above in Edge, on a wide and a narrow screen. The colours were compared with version D by looking at pictures, not by a test.

Settled while building:

- **An address that leads to nothing is not changed.** The page says that there is no such view right now, and shows it when the plugin returns. When a plugin is disabled while its view is open, the same happens.
- **Only an empty address is filled in**, with the last view, or else the first entry. The back button does not return to the empty one.
- **A plugin with a view but without an entry of its own** gets one with its name and first letter. The same goes for an entry that cannot be drawn, and it then has a `!`.
- **A plugin that cannot be loaded has an entry too**, which leads to the reason.
- **The title of the view is also the title of the browser tab**, so that the history of the browser can be read.
- **The SDK works in a browser that refuses to save.** It could not even connect before. Such a browser is a new client each time the page is loaded, and has to be approved each time.
- **A finished plugin is moved to its place again if Windows refuses the first time**, which it does when another program is just looking at the new file. The browser test found that a plugin could then be missing until F1 was started again.
- **The colours are variables**, such as `--f1-accent`, with the light ones ready for ticket 12. Only dark can be used until then.

To know in later tickets:

- Buttons and sliders still look as Edge draws them. That is ticket 12.
- The top bar has only the title. The toolbar and the panels are ticket 13, and the icons at the right end 12 and 15.
- The footer says so when the connection is closed for good, with a button that reloads the page, but no test has tried it. A page is closed for good only in rare cases, such as when another client has got its name.
- When the names are hidden, the icons move a little, because each entry is centred in its place.
