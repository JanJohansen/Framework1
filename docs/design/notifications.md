# Notifications design

**Approved by the owner 2026-12-28.** The [decisions](#decided-by-the-owner) are the owner's own, and the rest was proposed by the assistant.

Anything in F1 can show a notification: that there is a new version, that a flow has stopped, or that a battery is low. It is shown on every page that is open, whatever F1 is used for. Nothing here is about homes in particular.

## Decided by the owner

2026-12-28:

- **Two roles for now:** administrators, and everybody. The design is prepared for notifications to one person.
- **Three levels,** and it is easy to add more: information, warning and alarm.
- **Closing counts everywhere.** A role is for the whole system, so what is closed in one place is closed in all others, and moves to the notification log.
- **One whose cause is gone ends by itself.** An alarm stays until it is also acknowledged.
- **Administrators are told** about a new version, a plugin or a flow that has stopped, and a backup that failed.
- **Flows have a block that sends a notification,** and perhaps one that lists them.
- **A battery is low** when the device says so or its level is below 15 %, until it is above 20 %. There is one notification for each device, and the limit can be changed.
- **They are shown everywhere,** according to the role, also on a dashboard that fills the screen.
- **A popup is in the lower right corner,** and the place can perhaps be changed. It is red for an alarm, yellow for a warning and green for information. The green one goes away by itself.
- **A bell at the right of the footer** has the same colours, and says that there is something in the notification center.
- **Administrators choose which sources are enabled.**
- **The core keeps the notifications,** and the notification center is a plugin. The core is a framework for any use and assumes nothing about it, and notifications belong in such a framework.
- **What is closed while its cause remains stays closed** until the cause has been gone and returns.
- **Information stays in the notification center after its popup has gone away,** with a green bell, until somebody closes it.
- **The red button for a new version goes away.** Its notification leads to Admin, where the restart is.
- **The block that lists notifications has outputs for each level.**
- **A whole plugin is too much for low batteries.** The owner would rather have a script that finds objects and sends notifications.
- **What a script finds is generic:** any type of object, and any property or port of it. A way to follow only outputs that measure something, such as a battery, was proposed and was too special.
- **Reaching a phone where F1 is not open** is a part of its own, later. So is muting a single device, if it is wanted at all.

## What is where

| Where | What |
| --- | --- |
| **Core** | Keeping the current notifications and the notification log, who may close them, the sources and what administrators have chosen for them. It also makes those about F1 itself |
| **Main frame** | The bell and the popups |
| **Framework SDK** | Sending a notification from a plugin, and the list of levels |
| **Plugin `notifications`** | The notification center: the current notifications, the notification log and the sources |
| **Plugin `flow`** | The blocks, what scripts can do, and the notification that a flow has stopped |
| **A script in a flow** | Finding low batteries |

- **The core keeps them because it needs them itself.** It is the core that knows that a plugin has stopped or a backup has failed, and it never depends on a plugin. They must also be seen when every plugin fails. History is divided in the same way.
- **What looks for something is always outside of the core.** The core knows nothing about batteries.

## How they are represented

**Each notification is an object of its own, and one object has the calls.**

| Object | Has |
| --- | --- |
| `f1/notifications` | The calls `show`, `end`, `close` and `log`, which gives the notification log. For each level, how many there are now |
| `f1/notification-17` | One that is current, with the type `notification@1`. It is gone when it is closed or has ended, and is then in the notification log, whose entries are saved as one list and are not objects |

- **A sender uses the calls and owns nothing.** The notification then remains when the sender stops, which may be just what it is about.
- **One list on one object was considered.** A change to one notification would send the whole list again, since F1 replaces an array as a whole. It could also never be decided who may see which notification, as is needed when they are to one person.
- **Few see the calls.** Plugins have a function in the SDK, flows have a block, and scripts have `notifications`.

## A notification

Each one that is current is a live object of F1, such as `f1/notification-17`, with the type `notification@1`. It can therefore be found, followed and shown like everything else.

| Output | Is |
| --- | --- |
| `title`, `text` | What the notification says |
| `level` | `information`, `warning` or `alarm` |
| `to` | Its targets: a list of roles, and later also of users, such as `["role:administrator", "user:anna"]`. Whoever is in any of them gets it. For now there are `role:administrator` and `role:everybody` |
| `source` | The source that it comes from |
| `about` | The object that it is about, if any |
| `leadsTo` | A place in F1 that is opened with a click, if any. It begins with `#/`, since anything else could run a program in the page |
| `startedAt`, `endedAt` | When it began, and when its cause was gone |

There are two ways to send one:

- **While something is the case,** such as a low battery. The sender gives it a key, and says when it is over. The same key again changes the notification and makes no new one, also after a restart. The key is any text that the sender chooses, and tells one notification of the source from the others.
- **Once,** for something that has happened. It has no end, and stays until somebody closes it.

## Levels

| Level | Colour | Popup | Leaves by itself when the cause is gone |
| --- | --- | --- | --- |
| Information | Green | Goes away after 8 seconds. The bell stays green until the notification is closed | Yes |
| Warning | Yellow | Stays until it is closed | Yes |
| Alarm | Red | Stays until it is acknowledged | No |

- **A level is one entry in the list `notificationLevels`,** in the protocol and the SDK: its name, order, colour and icon, how long its popup stays, and whether it must be acknowledged. Everything else reads that list, so a new level is a new entry. A page that does not know a level shows it as a warning.
- **Each has its own icon too,** since not everybody can tell red from green.

## Closing

- **To close is to move it to the notification log,** on every page at once. The log says which client did it and when.
- **An alarm has the button "Acknowledge"** where others have "Close". It does the same.
- **What is closed while its cause remains does not come back** until the cause has been gone and returns, or it has become more serious. A battery that is still low thus gives one notification. The notification center shows that it still goes on.
- **A green popup that goes away is not closed.** It is still in the notification center.
- **Whoever gets a notification can close it.** Only administrators can close what is for administrators, and the core checks it.
- **The log is kept for 90 days,** with at most 2000 entries.
- **A source can have 100 that are current.** More are refused, so that a sender with a mistake does not fill every page.

## On the page

- **The bell** is at the far right of the footer. It has the colour of the highest level there is and the number of notifications, and is grey without any. It opens a small list, with a way to the notification center.
- **At most three popups are shown,** with the highest level and then the newest first, and below them "4 more".
- **When a page is opened,** warnings and alarms that are current are shown, and information is not.
- **On a dashboard that fills the screen,** the popups are shown, and a small bell in the corner while there is something.
- **The corner is chosen in each browser,** in the window of the bell. It is the lower right one from the start.
- **The notification center has no popups over its own list,** since it shows the same.
- **The red button for a new version is gone.** It has become a notification that leads to Admin, where the news and "Restart with the new version" are. They are there also after the notification is closed.

## Sources

A source is what notifications come from, such as "Low batteries", "Backup" or one flow. It is an object with the type `notification-source@1`, and belongs to whoever sends them. It is announced before anything is sent, so an administrator finds it in the list from the start.

It has a [configuration](core-db.md#configuration), which only administrators change: whether it is enabled, its level and who gets it. What the sender says counts as long as nothing is chosen. A source that is disabled makes no notifications, and those that it has are closed.

Every flow that can send is a source, called what the flow is called. F1 has the sources "New versions", "Failed backups" and "Stopped plugins", and the flow plugin has "Stopped flows". A plugin that is back within 5 seconds is not told about.

## In flows

| Block | Inputs and calls | Outputs | Settings |
| --- | --- | --- | --- |
| Send notification | `active`: there while it is true, and ends when it is false. `send`: once. `text`, for a text that is made in the flow | `closed`, an event when somebody has closed it | The title, the text, the level and who gets it |
| Notifications | | For each level, how many there are and an event when one arrives: `alarms` and `alarmArrived`, `warnings` and `warningArrived`, `information` and `informationArrived`. Also `list`, with all of them | The name of a source, or all of them |

The second can turn on a lamp when there is an alarm, with Compare after `alarms`. An event carries the title. Those that are there when the flow starts are counted, but have not arrived. Its outputs are made from the list of levels, so a new level gets its own.

When a flow is disabled, its notifications end, since nobody knows any more whether it goes on. The same goes for a node that is removed.

## Scripts that find objects

A script in a flow gets two things besides its ports, `objects` and `notifications`. This tells about a battery until it is charged:

```ts
function setup() {
  // Runs for each device that there is, for each new one, and each time one changes.
  objects.follow({ type: "device" }, (device) => {
    const battery = device.outputs.battery?.value;
    if (battery < 15) notifications.show(device.id, { title: `${device.name} has a low battery`, level: "warning", about: device.id });
    if (battery > 20) notifications.end(device.id);
  });
}
```

| Written | Does |
| --- | --- |
| `objects.find(search)` | Gives the objects that fit right now, once |
| `objects.follow(search, onChange, onGone)` | Runs `onChange` for each object that fits, each new one and each change, with the object as it was before as the second argument. `onGone` gets one that is gone |
| `objects.followValue(address, onValue)` | Follows any property or port by its [address](protocol.md#subscriptions), such as `hue/lamp-3:outputs.on.value` or `hue/lamp-3:name`, and also an event |
| `notifications.show(key, notification)` | Shows one while something is the case. Without the key, it is about something that has happened |
| `notifications.end(key)` | What the key was used for is over. Without a key, all that this script has going on is |

- **A search is a [query](protocol.md#subscriptions) as everywhere in F1:** by `id`, `type`, `tags`, `userTags`, `owner` and `online`. An ID by itself finds that object.
- **An object has all that F1 knows about it:** its ID, name, types, tags, configuration, and each input, output and call with its value, name, description, value type and unit. A script can therefore recognise what it looks for in any way.
- **The ID is that of the object in F1,** such as `home-assistant/device/front_door`. It is a good key for a notification about the object, since it is different for each and never changes.
- **`follow` and `followValue` give something** with `stop()`, and `ready`, which is finished when all that there is now has been told.
- **There is no other type of script outside of flows.** A flow with one script in it is already a program of its own: it has a thread, a log, a draft and deploy, it can be disabled and exported, and its script can be made a [type](script-types.md). A second type of script would need all of that again.
- **It reads, and controls nothing.** What a script changes still goes through its ports, so the drawing shows what a flow controls. What it has found is frozen, so an attempt to change it is an error. The owner has decided that an administrator can [allow a script to modify objects](script-api.md#modifying), which is not built yet.
- **The panel says how many objects a script follows,** since no links show it. It is also in the debug output `_follows` of the node.
- **The flow engine does the work,** in `object-reader.ts`. It has the connection and passes on only what the script has asked for. What changes within 20 milliseconds is told together. What a script follows ends when its flow stops.
- **Each node has keys of its own,** so two scripts in a flow can use the same.
- **A value that is only sent [on demand](framework-sdk.md#events-and-on-demand-values)** is missing in an object, and is followed by its address.

**Low batteries is a flow that comes as an example,** [low-batteries.f1.json](../../plugins/flow/examples/low-batteries.f1.json), and is imported and deployed. The script finds outputs of devices with "battery" in their name. It uses the level when its unit is %, and "Battery low" or the text "low" of a device that only says that. The limit is an input.

## Prepared for one person

F1 knows clients and not people. `to` is a list from the start, so that a person can be added without a new version of the type. What cannot be prepared now is secrecy: every approved client can read every object. Notifications to one person therefore wait for users and for who may see what.
