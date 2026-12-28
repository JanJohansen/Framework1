# Notifications design

**Proposed 2026-12-28, and not approved or built yet.** The [decisions](#decided-by-the-owner) are the owner's, and the rest is proposed by the assistant. What is open is in the [questions](../../plan/questions.md#notifications).

Anything in F1 can tell people something: that there is a new version, that a flow has stopped, or that a battery is low. It is shown on every page that is open, whatever F1 is used for. Nothing here is about homes in particular.

## Decided by the owner

2026-12-28:

- **Two roles for now:** administrators, and everybody. The design is prepared for notifications to one person.
- **Three levels,** and it is easy to add more: information, warning and alarm.
- **Closing counts everywhere.** A role is for the whole system, so what is closed in one place is closed in all others, and moves to the earlier notifications.
- **One whose cause is gone ends by itself.** An alarm stays until it is also acknowledged.
- **Administrators are told** about a new version, a plugin or a flow that has stopped, and a backup that failed.
- **Flows have a block that sends a notification,** and perhaps one that lists them.
- **A battery is low** when the device says so or its level is below 15 %, until it is above 20 %. There is one notification for each device, and the limit can be changed.
- **They are shown everywhere,** according to the role, also on a dashboard that fills the screen.
- **A popup is in the lower right corner,** and the place can perhaps be changed. It is red for an alarm, yellow for a warning and green for information. The green one goes away by itself.
- **A bell at the right of the footer** has the same colours, and says that there is something in the notification center.
- **Administrators choose which sources are enabled.**
- **Reaching a phone where F1 is not open** is a part of its own, later. So is muting a single device, if it is wanted at all.

## What is where

| Where | What |
| --- | --- |
| **Core** | Keeping the notifications and the earlier ones, who may close them, the sources and what administrators have chosen for them. It also makes those about F1 itself |
| **Main frame** | The bell and the popups |
| **Framework SDK** | Sending a notification from a plugin, and the list of levels |
| **Plugin `notifications`** | The notification center: what is there now, the earlier ones, and the sources |
| **Plugin `flow`** | The blocks, and telling that a flow has stopped |
| **Plugin `batteries`** | Finding low batteries |

- **The core keeps them because it needs them itself.** It is the core that knows that a plugin has stopped or a backup has failed, and it never depends on a plugin. They must also be seen when every plugin fails. History is divided in the same way.
- **What looks for something is always outside of the core.** The core knows nothing about batteries.

## A notification

Each one that is current is a live object of F1, such as `f1/notification-17`, with the type `notification@1`. It can therefore be found, followed and shown like everything else.

| Output | Is |
| --- | --- |
| `title`, `text` | What is told |
| `level` | `information`, `warning` or `alarm` |
| `to` | Who gets it: a list such as `["role:administrator"]` or `["role:everybody"]`. One person can later be `user:…` |
| `source` | The source that it comes from |
| `about` | The object that it is about, if any |
| `leadsTo` | A place in F1 that is opened with a click, if any |
| `startedAt`, `endedAt` | When it began, and when its cause was gone |

There are two ways to send one:

- **While something is the case,** such as a low battery. The sender gives it a key, and says when it is over. The same key again changes the notification and makes no new one, also after a restart.
- **Once,** for something that has happened. It has no end, and stays until somebody closes it.

## Levels

| Level | Colour | Popup | Leaves by itself when the cause is gone |
| --- | --- | --- | --- |
| Information | Green | Goes away after 8 seconds. The bell stays green until the notification is closed | Yes |
| Warning | Yellow | Stays until it is closed | Yes |
| Alarm | Red | Stays until it is acknowledged | No |

- **A level is one entry in a list in the SDK:** its name, order, colour and icon, how long its popup stays, and whether it must be acknowledged. Everything else reads that list, so a new level is a new entry. A page that does not know a level shows it as a warning.
- **Each has its own icon too,** since not everybody can tell red from green.

## Closing

- **To close is to move it to the earlier ones,** on every page at once. The earlier ones say which client did it and when.
- **An alarm has the button "Acknowledge"** where others have "Close". It does the same.
- **What is closed while its cause remains does not come back** until the cause has been gone and returns. A battery that is still low is thus told about once. The notification center shows that it still goes on.
- **A green popup that goes away is not closed.** It is still in the notification center.
- **Whoever gets a notification can close it.** Only administrators can close what is for administrators, and the core checks it.
- **Earlier ones are kept for 90 days.**

## On the page

- **The bell** is at the far right of the footer. It has the colour of the highest level there is and the number of notifications, and is grey without any. It opens a small list, with a way to the notification center.
- **At most three popups are shown,** with the highest level and then the newest first, and below them "4 more".
- **When a page is opened,** warnings and alarms that are current are shown, and information is not.
- **On a dashboard that fills the screen,** the popups are shown, and a small bell in the corner while there is something.
- **The corner is chosen in each browser,** as the colours are. It is the lower right one from the start.
- **The red button for a new version goes away.** It becomes a notification that leads to Admin, where the news and "Restart with the new version" are. They are there also after the notification is closed.

## Sources

A source is what notifications come from, such as "Low batteries", "Backup" or one flow. It is an object with the type `notification-source@1`, and belongs to whoever sends them. It is announced before anything is sent, so an administrator finds it in the list from the start.

It has a [configuration](core-db.md#configuration), which only administrators change: whether it is enabled, its level and who gets it. The sender gives the defaults. A source that is disabled makes no notifications, and those that it has are closed.

Every flow with a block for sending is a source, called what the flow is called.

## In flows

| Block | Inputs and calls | Outputs | Settings |
| --- | --- | --- | --- |
| Send notification | `active`: there while it is true, and ends when it is false. `send`: once. `text`, for a text that is made in the flow | `closed`, an event | The title, the text, the level and who gets it |
| Notifications | | `count`, `highestLevel`, `list`, and the event `arrived` | Which levels and sources |

The second can turn on a lamp when there is an alarm.

## Low batteries

Three ways were considered:

| Way | For | Against |
| --- | --- | --- |
| **A flow** | Can be made as soon as there is a block | Each device must be linked by hand, and a new one is forgotten |
| **A script that finds objects** | Users can make and change it, and it is useful for much else, such as "all windows are closed" | F1 has no such API. Today, a script reaches F1 only through its ports, so that the drawing shows what affects what |
| **A small plugin** | Finds every battery by itself, also new ones, with what plugins can already do | Needs a programmer to change more than its settings |

**Proposed: a small plugin of its own,** `batteries`. It can be disabled where F1 is used for something else.

It must know which outputs are about a battery. Only the Home Assistant plugin knows today, and the names of ports are different for each device. Proposed: a port can say what it measures in its definition, `measures: "battery"`, and any plugin can say so.

**A script that finds objects is worth making too,** as [a part of its own](../../plan/README.md#later). It could be a block "Find objects", with a query as its setting and what it finds as an output. The drawing would then still show what the flow depends on.

## Prepared for one person

F1 knows clients and not people. `to` is a list from the start, so that a person can be added without a new version of the type. What cannot be prepared now is secrecy: every approved client can read every object. Notifications to one person therefore wait for users and for who may see what.
