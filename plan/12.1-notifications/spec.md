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

## Out of scope

Users, notifications on a phone where F1 is not open, muting a single device, and scripts that control what they find.

## Tickets

| Ticket | Status |
| --- | --- |
| [01 F1 keeps notifications](tickets/01-f1-keeps-notifications.md) | Done |
| [02 The bell and the popups](tickets/02-the-bell-and-the-popups.md) | Done |
| [03 The notification center](tickets/03-the-notification-center.md) | Done |
| [04 Blocks in flows](tickets/04-blocks-in-flows.md) | Done |
| [05 Scripts that find objects](tickets/05-scripts-that-find-objects.md) | Done |
| [06 Technical terms](tickets/06-technical-terms.md) | Done |
| [07 The API of scripts is that of F1](tickets/07-the-api-of-scripts-is-that-of-f1.md) | Waits for the owner to approve the [design](../../docs/design/script-api.md) |
