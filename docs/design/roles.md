# Roles design

**Agreed 2026-12-31, and nothing of it is built.** The owner asked for it: there are only administrators and everybody else today, so flows are either for all or for nobody but administrators. The questions about the roles are [answered](#decided). How they fit in [access control](access-control.md) as a whole, and what a link may do, is being discussed.

## Three roles

| | Guest | Developer | Administrator |
| --- | --- | --- | --- |
| Sees dashboards and notifications, and uses what is on them | Yes | Yes | Yes |
| Sees saved views of History | [Those on a dashboard](#history-for-guests) | Yes | Yes |
| Has the page History, with Browse, and makes views | | Yes | Yes |
| Uses what is [protected](#protected-objects), such as a freezer | | Yes | Yes |
| Has Flows, the Explorer, Speech and Audio, also uploading audio files | | Yes | Yes |
| Uses and configures Agents and Video, also agent definitions | | Yes | Yes |
| Sees Admin, without secrets and the download of backups | | Read-only | Yes |
| Changes flows, scripts, dashboards, voices, tags, and what is recorded | | Yes | Yes |
| Approves clients and gives roles, adds plugins and sets them up, also keys and the addresses of model servers, backups, new versions | | | Yes |

Each role may do all that the one before it may. A client has one role, and is a guest until it gets another.

## What it means

- **The role belongs to a browser and not to a person,** as an approval does now, since F1 knows no people. A tablet on the wall is a guest whoever stands in front of it. People who log in can come later: logging in would then give the browser the role of that person, and everything below stays the same.
- **F1 itself decides, and the page follows.** The hub refuses the calls and the inputs that a role may not use. The page leaves out what would be refused.
- **A developer is trusted.** A script in a flow can use everything that F1 can on its computer, also its files. The line between a developer and an administrator therefore protects from mistakes, and not from somebody who means harm. The line between a guest and a developer is a real one.
- **A guest can still read every object,** with a program instead of the page. Limiting that means a check of every subscription, and is not a part of this.
- **Programs are clients too.** A device, such as a small sensor, is a guest as well, which is what it may do today. Installed plugins are as they are now. An AI agent gets the role that it needs, so one that only builds flows is a developer and no longer an administrator.

## History for guests

The owner decided 2026-12-31 that guests do not get the history browser, since everything can be seen there, and that they do not make views.

- **A guest sees saved views that somebody has put on a dashboard,** each an instance of `history.view@1`, such as `history/view-3`. Whoever makes the dashboard thereby decides what is seen.
- **Nothing leads a guest to Browse:** the page History is not in the menu, its address says that it is not for guests, and neither a card with a value nor the name of a saved view is a link.
- **It is the page that leaves it out.** As with the objects below, a program of a guest could still ask F1 for history.

## Object types and instances

Roles control access to instances of these types. No new type is needed.

| Object type | Instances | What a role changes |
| --- | --- | --- |
| `client@1` | One for each browser, program and device | Has the role, in the output `role` |
| `flow.flow@1` | One for each flow, such as `flow/evening-lights` | Developers change them. Guests do not see them |
| `dashboard.board@1` | One for each dashboard | Developers change them. Guests use what is on them |
| `history.view@1` | One for each saved view | Developers make and change them. Guests see those on a dashboard |
| `plugin@1` | One for each plugin | Administrators add them and set them up |
| Any type, such as `switchable@1` | One that is marked, such as the plug of the freezer | Is [protected](#protected-objects), whatever its type is. The mark is on the instance and not on the type |

## Protected objects

An administrator or a developer marks an object as protected in About. It is the user tag `protected`, which already keeps [AI agents](mcp.md#what-is-protected) away from it. The hub then refuses its inputs and calls from guests, and a card shows its values without controls. A link of a flow goes on working, since a developer has made it.

## What changes in the code

| Now | Then |
| --- | --- |
| The output `administrator` of a client | `role`, with `guest`, `developer` or `administrator` |
| The call `setAdministrator`, and `administrator` in `approve` | `setRole`, and `role` |
| `forAdministrators: true` on a call | `role: "developer"` or `role: "administrator"`. What says `forAdministrators` still means administrators, so an older plugin is not opened by mistake |
| The hub refuses every link to a call that is `forAdministrators` | It allows the link when whoever creates it has the role of the call. An [agent in a flow](talking.md#agents-in-flows) needs it |
| `isForAdministrators` in the UI of a plugin | `role`, in the same way |
| `role:administrator` and `role:everybody` for notifications | `role:developer` too, which administrators also get |

The hub already checks all of this in a few places, which is where the rule changes. The most work is to go through every call that is for administrators today, about 20 files, and decide which of them a developer may make.

**When F1 gets it,** administrators stay administrators, and all others become guests. Those lose Flows and the pages that only a developer has, until they get another role.

## Decided

The owner, 2026-12-31:

- The three roles are guest, developer and administrator, and they come before people who log in.
- Protected objects are a part of the first version.
- Guests have neither the history browser nor the making of views. They see only the saved views that are on a dashboard.
- Developers have all of the pages Audio, Agents and Video, and see Admin read-only, 2027-01-01. Guests use a global push to talk on a dashboard, and do not see the page Audio.
