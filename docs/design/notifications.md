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
- **The core keeps the notifications,** and the notification center is a plugin. The core is a framework for any use and assumes nothing about it, and notifications belong in such a framework.
- **What is closed while its cause remains stays closed** until the cause has been gone and returns.
- **Information stays in the notification center after its popup has gone away,** with a green bell, until somebody closes it.
- **The red button for a new version goes away.** Its notification leads to Admin, where the restart is.
- **The block that lists notifications has outputs for each level.**
- **A whole plugin is too much for low batteries.** The owner would rather have a script that finds objects and sends notifications.
- **Reaching a phone where F1 is not open** is a part of its own, later. So is muting a single device, if it is wanted at all.

## What is where

| Where | What |
| --- | --- |
| **Core** | Keeping the notifications and the earlier ones, who may close them, the sources and what administrators have chosen for them. It also makes those about F1 itself |
| **Main frame** | The bell and the popups |
| **Framework SDK** | Sending a notification from a plugin, and the list of levels |
| **Plugin `notifications`** | The notification center: what is there now, the earlier ones, and the sources |
| **Plugin `flow`** | The blocks, what scripts can do, and telling that a flow has stopped |
| **A script in a flow** | Finding low batteries |

- **The core keeps them because it needs them itself.** It is the core that knows that a plugin has stopped or a backup has failed, and it never depends on a plugin. They must also be seen when every plugin fails. History is divided in the same way.
- **What looks for something is always outside of the core.** The core knows nothing about batteries.

## How they are represented

**Each notification is an object of its own, and one object has the calls.**

| Object | Has |
| --- | --- |
| `f1/notifications` | The calls `show`, `end`, `close` and `earlier`, which gives the earlier ones. For each level, how many there are now |
| `f1/notification-17` | One that is current, with the type `notification@1`. It is gone when it is closed or has ended, and is then among the earlier ones, which are saved in a table and are not objects |

- **A sender uses the calls and owns nothing.** The notification then remains when the sender stops, which may be just what it is about.
- **One list on one object was considered.** A change to one notification would send the whole list again, since F1 replaces an array as a whole. It could also never be decided who may see which notification, as is needed when they are to one person.
- **Few see the calls.** Plugins have a function in the SDK, flows have a block, and scripts have `notifications`.

## A notification

Each one that is current is a live object of F1, such as `f1/notification-17`, with the type `notification@1`. It can therefore be found, followed and shown like everything else.

| Output | Is |
| --- | --- |
| `title`, `text` | What is told |
| `level` | `information`, `warning` or `alarm` |
| `to` | Its targets: a list of roles, and later also of users, such as `["role:administrator", "user:anna"]`. Whoever is in any of them gets it. For now there are `role:administrator` and `role:everybody` |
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
| Notifications | | For each level, how many there are and an event when one arrives: `alarms` and `alarmArrived`, `warnings` and `warningArrived`, `information` and `informationArrived`. Also `list`, with all of them | Which sources |

The second can turn on a lamp when there is an alarm. Its outputs are made from the list of levels, so a new level gets its own.

## Scripts that find objects

Proposed 2026-12-28, after the owner found a plugin too much for low batteries. A script in a flow gets two things besides its ports, `objects` and `notifications`:

```ts
function setup() {
  // Runs for each battery that there is, for each new one, and each time one changes.
  objects.followOutputs({ type: "device@1", measures: "battery" }, (output) => {
    const { id, name } = output.object;
    if (output.value < inputs.limit.value) {
      notifications.show(id, { level: "warning", title: `${name} has a low battery`, about: id });
    } else if (output.value > inputs.limit.value + 5) {
      notifications.end(id);
    }
  });
}
```

- **There is no other type of script outside of flows.** A flow with one script in it is already a program of its own: it has a thread, a log, a draft and deploy, it can be disabled and exported, and its script can be made a [type](script-types.md). A second type of script would need all of that again.
- **It reads, and controls nothing.** What a script changes still goes through its ports, so the drawing shows what a flow controls, and agents cannot get around what is [protected](agents.md#what-is-protected). Whether scripts may also set inputs and run calls by themselves is decided when somebody needs it.
- **The node says what it follows,** such as "Follows 23 outputs", with the list, since no links show it.
- **The flow engine does the work.** It has the connection and passes on only what the script has asked for, as it does with ports. What a script follows ends when its flow stops.
- **An output can say what it measures,** with `measures: "battery"` in its definition. The Home Assistant plugin is the one that knows it. To the core it is only a text.

**Low batteries is then a flow that comes as an example,** and is imported and deployed. The script has the limit as an input, and also uses what a device itself says about its battery.

## Prepared for one person

F1 knows clients and not people. `to` is a list from the start, so that a person can be added without a new version of the type. What cannot be prepared now is secrecy: every approved client can read every object. Notifications to one person therefore wait for users and for who may see what.
