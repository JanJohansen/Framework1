# Roles design

**Proposed 2026-12-31, and nothing of it is built.** The owner asked for it: there are only administrators and everybody else today, so flows are either for all or for nobody but administrators. The suggested answers to what must be decided are at the [end](#to-decide).

## Three roles

| | Guest | Developer | Administrator |
| --- | --- | --- | --- |
| Sees dashboards and notifications, and uses what is on them | Yes | Yes | Yes |
| Sees History | Yes | Yes | Yes |
| Uses what is [protected](#protected-objects), such as a freezer | | Yes | Yes |
| Has Flows, the Explorer and Speech | | Yes | Yes |
| Changes flows, scripts, dashboards, voices, tags, and what is recorded | | Yes | Yes |
| Approves clients and gives roles, adds plugins and sets them up, backups, new versions | | | Yes |

Each role may do all that the one before it may. A client has one role, and is a guest until it gets another.

## What it means

- **The role belongs to a browser and not to a person,** as an approval does now, since F1 knows no people. A tablet on the wall is a guest whoever stands in front of it. People who log in can come later: logging in would then give the browser the role of that person, and everything below stays the same.
- **F1 itself decides, and the page follows.** The hub refuses the calls and the inputs that a role may not use. The page leaves out what would be refused.
- **A developer is trusted.** A script in a flow can use everything that F1 can on its computer, also its files. The line between a developer and an administrator therefore protects from mistakes, and not from somebody who means harm. The line between a guest and a developer is a real one.
- **A guest can still read every object,** with a program instead of the page. Limiting that means a check of every subscription, and is not a part of this.
- **Programs are clients too.** A device, such as a small sensor, is a guest as well, which is what it may do today. Installed plugins are as they are now. An AI agent gets the role that it needs, so one that only builds flows is a developer and no longer an administrator.

## Protected objects

An administrator or a developer marks an object as protected in About. The hub then refuses its inputs and calls from guests, and a card shows its values without controls. A link of a flow goes on working, since a developer has made it.

## What changes in the code

| Now | Then |
| --- | --- |
| The output `administrator` of a client | `role`, with `guest`, `developer` or `administrator` |
| The call `setAdministrator`, and `administrator` in `approve` | `setRole`, and `role` |
| `forAdministrators: true` on a call | `role: "developer"` or `role: "administrator"`. What says `forAdministrators` still means administrators, so an older plugin is not opened by mistake |
| `isForAdministrators` in the UI of a plugin | `role`, in the same way |
| `role:administrator` and `role:everybody` for notifications | `role:developer` too, which administrators also get |

The hub already checks all of this in a few places, which is where the rule changes. The most work is to go through every call that is for administrators today, about 20 files, and decide which of them a developer may make.

**When F1 gets it,** administrators stay administrators, and all others become guests. Those lose Flows and the pages that only a developer has, until they get another role.

## To decide

| Question | Suggested answer |
| --- | --- |
| Are these three right, with the names Guest, Developer and Administrator? | Yes. The family uses the home as guests. The page can say "User" instead, if "Guest" sounds wrong for somebody who lives there |
| Do roles come before people who log in? | Yes. They are useful alone, and nothing is thrown away |
| Do guests have History? | Yes, since a value on a dashboard leads there |
| Is protecting objects a part of the first version? | Yes, since it is what a guest should not be able to do |
