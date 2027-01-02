# The roles

**Agreed 2026-12-31, changed and built 2027-01-02.** What a role is, and how the hub checks it, is in [access control](access-control.md). This page says what the three roles for people may do. They are the roles that F1 comes with, and administrators can change them and add others.

## Three roles

| | Guest | Developer | Administrator |
| --- | --- | --- | --- |
| Sees dashboards and notifications, and uses what is on them | Yes | Yes | Yes |
| Sees saved views of History | [Those on a dashboard](#history-for-guests) | Yes | Yes |
| Has the page History, with Browse, and makes views | | Yes | Yes |
| Uses what has the tag [`protected`](access-control.md#the-tag-protected), such as a freezer | | Yes | Yes |
| Has Flows, the Explorer, Speech and Audio, also uploading audio files | | Yes | Yes |
| Uses and configures Agents and Video, also agent definitions | | Yes | Yes |
| Sees Admin, without secrets and the download of backups | | Read-only | Yes |
| Changes flows, scripts, dashboards, voices, tags, and what is recorded | | Yes | Yes |
| Approves clients and gives roles, adds plugins and sets them up, also keys and the addresses of model servers, backups, new versions | | | Yes |

A client has one role, and is a guest until it gets another.

- **The role belongs to a browser and not to a person,** as an approval does now. A tablet on the wall is a guest whoever stands in front of it. People who log in can come later, and the browser then gets the role of that person.
- **A developer is trusted.** A script in a flow can use everything that F1 can on its computer, also its files. The line between a developer and an administrator therefore protects from mistakes, and not from somebody who means harm.
- **Programs are clients too.** A device, such as a small sensor, is a guest. Installed plugins and external AI agents have [roles of their own](access-control.md#the-roles-that-f1-comes-with).
- **Notifications** can be for developers too, with `role:developer`, and administrators also get them.

**When F1 got the roles,** administrators stayed administrators, and all others became guests. Those lost the pages that they could only look at before.

## History for guests

The owner decided 2026-12-31 that guests do not get the history browser, since everything can be seen there, and that they do not make views.

- **A guest sees saved views that somebody has put on a dashboard,** each an instance of `history.view@1`, such as `history/view-3`. Whoever makes the dashboard thereby decides what is seen.
- **Nothing leads a guest to Browse:** the page History is not in the menu, its address says that it is not for guests, and neither a card with a value nor the name of a saved view is a link.
- **It is the page that leaves it out.** A program of a guest could still ask F1 for history, unless a rule gives the role None on the object.

## Decided

The owner, 2026-12-31:

- The three roles are guest, developer and administrator, and they come before people who log in.
- Guests have neither the history browser nor the making of views. They see only the saved views that are on a dashboard.
- Developers have all of the pages Audio, Agents and Video, and see Admin read-only, 2027-01-01. Guests use a global push to talk on a dashboard, and do not see the page Audio.
