# Spec: notifications

Anything in F1 can tell people something, and it is seen on every page that is open. The owner approved the [design](../../docs/design/notifications.md) 2026-12-28.

## What it does

- F1 tells administrators about a new version, a backup that failed, and a plugin or a flow that has stopped.
- A popup in the corner tells about something new, and a bell in the footer says that there is something.
- The notification center shows what there is now, what there was, and where notifications come from.
- Flows send notifications and react to them.
- A script finds objects by itself, so that one script can look after all batteries.

## Decisions

By the owner, 2026-12-28, besides those in the [design](../../docs/design/notifications.md#decided-by-the-owner):

- **What a script can find is generic:** any object, and any property or port of it. A way to find only outputs that measure something was proposed first, and was too special.
- **A script gets `f1` as in the SDK,** so that a developer only learns one concept.
- **`onChange` of a query gives a patch** with what has changed or was removed, and not all matches.
- **An administrator can allow a script to modify objects.** The calls that modify are kept apart from those that read.

## Out of scope

Users, notifications on a phone where F1 is not open, and muting a single device.

## Tickets

| Ticket | Status |
| --- | --- |
| [01 F1 keeps notifications](tickets/01-f1-keeps-notifications.md) | Done |
| [02 The bell and the popups](tickets/02-the-bell-and-the-popups.md) | Done |
| [03 The notification center](tickets/03-the-notification-center.md) | Done |
| [04 Blocks in flows](tickets/04-blocks-in-flows.md) | Done |
| [05 Scripts that find objects](tickets/05-scripts-that-find-objects.md) | Done |
| [06 Technical terms](tickets/06-technical-terms.md) | Done |
| [07 The API of scripts is that of F1](tickets/07-the-api-of-scripts-is-that-of-f1.md) | Done |
| [08 A second input of a script](tickets/08-a-second-input-of-a-script.md) | Done |
| [09 The changes of a query are a patch](tickets/09-the-changes-of-a-query-are-a-patch.md) | Done |
| [10 Scripts that modify objects](tickets/10-scripts-that-modify-objects.md) | Put off |
| [11 The ports that a node shows after a deploy](tickets/11-the-ports-that-a-node-shows.md) | Done |
| [12 The button has a state](tickets/12-the-button-has-a-state.md) | Done |
| [13 Tests that do not depend on the load](tickets/13-tests-that-do-not-depend-on-the-load.md) | Done |
| [14 Popups cover nothing](tickets/14-popups-cover-nothing.md) | Replaced by 15 |
| [15 Popups lie over the page](tickets/15-popups-lie-over-the-page.md) | To be tried |
