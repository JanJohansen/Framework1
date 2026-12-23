# 16: The admin plugin

**What to build:** The owner approves a second device from the page, and manages clients and plugins there.

**Blocked by:** 04, 10, 12

**Status:** ready-for-agent

**Design:** [the admin plugin](../spec.md#the-admin-plugin)

- [ ] A plugin with only UI, which depends only on the framework SDK. It is at the bottom of the navigation and cannot be disabled
- [ ] The badge is the number of clients that wait for approval
- [ ] Three lists: those waiting, with code, name and description; clients, with connections and the switches Administrator and Disabled; and plugins, with the switch Disabled and what is wrong. Installed plugins are not among the clients
- [ ] Approve has a second choice, "Approve as administrator"
- [ ] Withdraw appears only for a disabled client. The switches of the last administrator and of the admin plugin cannot be used
- [ ] In a browser that is not an administrator, the lists can be read and nothing can be changed. The view says why
- [ ] A refused call shows its text where it was made
- [ ] The browser test approves a second browser, disables, enables and withdraws it, and disables a plugin
- [ ] The owner has approved a second device from the page
