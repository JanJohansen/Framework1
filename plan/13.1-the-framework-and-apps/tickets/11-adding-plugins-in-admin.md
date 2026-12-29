# 11: Adding plugins in Admin

**What to build:** an administrator sees the plugins that are available, and adds and removes them, with the [states and events](../../../docs/design/framework-and-apps.md#states-and-events) in the design.

**Blocked by:** [10](10-the-description-file.md)

- [x] Admin shows the icon, the title, the description and the state of each plugin
- [x] A plugin that is put in the folder can be found and added without a restart
- [x] Admin says that a plugin can do whatever F1 can do, before it is added
- [x] Removing keeps what the plugin has saved, unless the administrator chooses otherwise
- [x] A plugin whose folder is gone is shown as missing, and goes on when the folder is back
- [x] A home that is updated has the same plugins running and disabled as before
