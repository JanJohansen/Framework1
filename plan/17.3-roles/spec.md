# Spec: Roles

Each client has a role, and a role has rules that say what its clients may read, use and change. The family uses the home without seeing the technical parts, and a developer can work on flows without administrating F1. The owner agreed to the three roles 2026-12-31, and to rules that can be edited 2027-01-02.

Design: [access control](../../docs/design/access-control.md), and [what each role may do](../../docs/design/roles.md)

## What it does

- An administrator gives each client a role, and makes and changes roles in Admin.
- A rule is for an object type, a tag or a single object, such as everything in one room.
- Guests have dashboards and notifications, and the saved views of History that are on a dashboard.
- Developers also have the other pages, and change what is there.
- An object in the Explorer shows what each role may do with it, and why.

## Decisions

By the owner: what is [agreed](../../docs/design/access-control.md#agreed) in the design, and that the three roles come before users who log in.

Chosen by the assistant: an object with the level None answers as if it did not exist.

## What was found in the code

- **The hub checks `forAdministrators` in one place for calls,** and refuses every link to such a call in another. Configuration, user tags and recording are checked in a third. Inputs, streams and reading are not checked.
- **About 20 files declare calls for administrators.** Each call must be gone through.
- **The page has the check in several places:** the menu, Admin, Flows, dashboards, notifications and Agents.
- **An open query keeps no list of its matches,** so hiding objects in it needs no memory for each client.

## Out of scope

Users who log in, rules for single ports, and a fence around plugins and scripts.

## Tickets

| Ticket | Status |
| --- | --- |
| [01 A client has a role](tickets/01-a-client-has-a-role.md) | To be tried |
| [02 The hub checks the rules](tickets/02-the-hub-checks-the-rules.md) | To be tried |
| [03 Reading follows the rules](tickets/03-reading-follows-the-rules.md) | To be tried |
| [04 The editor for roles](tickets/04-the-editor-for-roles.md) | To be tried |
| [05 Pages follow the rules](tickets/05-pages-follow-the-rules.md) | To be tried |
| [06 History for guests](tickets/06-history-for-guests.md) | To be tried |
| [07 Protected is a rule](tickets/07-protected-is-a-rule.md) | To be tried |
