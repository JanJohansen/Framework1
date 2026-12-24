# 08: A plugin that is gone leaves nothing behind

**What to build:** A plugin that has been taken out of F1 is no longer in the navigation, in Admin or in the Explorer.

**Blocked by:** None

The Lamps plugin was removed from the code, but its page is still there. F1 saves an object for each plugin and never removes it, so the page still tries to load the UI of `plugin/lamps`. This was known, and written down as "later" in [ticket 16 of 5.1](../../5.1-main-frame-and-admin/tickets/16-the-admin-plugin.md).

- [x] When F1 starts, it removes the saved objects of plugins that are not installed any more
- [x] The Lamps page is gone from the navigation, and Lamps from the list of plugins in Admin, with the saved data that the owner has now
- [x] What an administrator has set for the plugin, its configuration and user tags, is kept, so that it is there again if the plugin is
- [x] An address that leads to a plugin that is gone, such as a bookmark to Lamps, opens something that exists
- [x] The saved type `home-assistant.entity@1`, which no object has had since [ADR 0008](../../../docs/decisions/0008-devices-are-the-objects.md), is gone too. A type whose plugin is only offline stays

**As built:**

- A type is removed when its plugin has been connected for five minutes without using it, since a plugin sends a type only when one of its objects has it. The types of a plugin that is not installed are removed when F1 starts.
- An address that leads to a plugin that is installed but disabled still says so, since the plugin may be enabled again.
