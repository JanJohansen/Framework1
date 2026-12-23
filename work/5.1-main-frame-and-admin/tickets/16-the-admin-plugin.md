# 16: The admin plugin

**What to build:** The owner approves a second device from the page, and manages clients and plugins there.

**Blocked by:** 04, 10, 12

**Status:** done

**Design:** [the admin plugin](../spec.md#the-admin-plugin)

- [x] A plugin with only UI, which depends only on the framework SDK. It is at the bottom of the navigation and cannot be disabled
- [x] The badge is the number of clients that wait for approval
- [x] Three lists: those waiting, with code, name and description; clients, with connections and the switches Administrator and Disabled; and plugins, with the switch Disabled and what is wrong. Installed plugins are not among the clients
- [x] Approve has a second choice, "Approve as administrator"
- [x] Withdraw appears only for a disabled client. The switches of the last administrator and of the admin plugin cannot be used
- [x] In a browser that is not an administrator, the lists can be read and nothing can be changed. The view says why
- [x] A refused call shows its text where it was made
- [x] The browser test approves a second browser, disables, enables and withdraws it, and disables a plugin
- [x] The owner has approved a second device from the page

## Comments

The owner tried it on 2026-12-23, and it looks good.

Built 2026-12-23. The part `admin` of the browser test uses the page as the owner would, with a second and a third browser that ask for approval. The functions that sort the clients, find the last administrator and read the plugins have tests of their own in `plugins/admin/test`.

Settled while building:

- **A client knows its own name:** `f1.name`. The view uses it to see whether this browser is an administrator, and marks it in the list.
- **A query can ask for `calls`**, so that a page knows beforehand what an object can be asked for. A plugin without `setDisabled` cannot be disabled, and the admin plugin does not need to know that this is itself.
- **"Withdraw" is below the name** of a disabled client, and not in a column of its own, so that the table fits on a phone.
- **A change of rights is seen at once.** When a browser becomes an administrator, its switches can be used without a reload.
- **The waiting screen** says that an administrator can approve the browser under Admin. The command is for when there is no such browser.
- **The browser test runs at most six parts at the same time**, since there are ten now, each with a browser of its own.

To know in later tickets:

- **A plugin that is not installed any more** is still in the list, and the page tries to load its UI. F1 saves the object of each plugin and never removes it. This happens only when a plugin is taken out of the list in `installed-plugins.ts`, and must be solved when plugins can be uninstalled.
- A browser gives no description of itself, so only its code and a name such as `browser-7f3a` tell it from others.
