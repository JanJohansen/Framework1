# Spec: Roles

Three roles, guest, developer and administrator, instead of administrators and everybody else. The family uses the home without seeing the technical parts, and a developer can work on flows without administrating F1. The owner agreed to it 2026-12-31.

[Design](../../docs/design/roles.md)

## What it does

- Each client has a role, which an administrator gives it in Admin.
- Guests have dashboards and notifications, and the saved views of History that are on a dashboard.
- Developers also have Flows, the Explorer, Speech and History, and change what is there.
- An object can be protected from guests.

## Decisions

By the owner, 2026-12-31: the three roles, that they come before users who log in, that protected objects are a part of it, and that guests have neither the History page nor a way to create views.

Chosen by the assistant: the user tag `protected`, which already keeps [AI agents](../../docs/design/mcp.md#what-is-protected) away from an object, also protects it from guests. One tag then means one thing.

## What was found in the code

- **The hub checks `forAdministrators` in one place for calls,** and refuses every link to such a call in another. Configuration, user tags and recording are checked in a third.
- **About 20 files declare calls for administrators.** Each call must be gone through.
- **The page has the check in several places:** the menu, Admin, Flows, dashboards, notifications and Agents.

## Out of scope

Users who log in, limiting what a guest can read through the protocol, and dashboards that only some may see.

## Tickets

| Ticket | Status |
| --- | --- |
| [01 A client has a role](tickets/01-a-client-has-a-role.md) | Not started |
| [02 Calls, configuration and links follow the role](tickets/02-calls-configuration-and-links-follow-the-role.md) | Not started |
| [03 Pages follow the role](tickets/03-pages-follow-the-role.md) | Not started |
| [04 History for guests](tickets/04-history-for-guests.md) | Not started |
| [05 Protected objects](tickets/05-protected-objects.md) | Not started |
