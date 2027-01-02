# 05: Pages follow the rules

**What to build:** each role sees only the pages and the buttons that it can use.

**Blocked by:** 02

- [ ] The page of a plugin is in the menu when the role has Use on the object of the plugin. It replaces `isForAdministrators`
- [ ] With Read, the UI of the plugin is still loaded, so that its cards work on dashboards
- [ ] An address that a role may not open says so, instead of an empty page
- [ ] Buttons and controls follow the level that they need, and no page asks whether the browser is an administrator
- [ ] Guests have Dashboards and Notifications, and developers have all pages, with Admin read-only
- [ ] Notifications can be for developers, which administrators also get
