# Spec: history

F1 remembers how things were. Each output and event has a button with a clock, which opens a graph or a list of its earlier values. The owner's devices are recorded without having to choose it.

[History in the Core DB](../../docs/design/core-db.md#history) · [Explorer design](../../docs/design/explorer.md)

## Decisions

By the owner, 2026-12-24:

- **A plugin suggests what is recorded** of its own objects, so that something is recorded from the start. The Home Assistant plugin suggests numbers, true and false, choices and events, and nothing that is for finding faults, except batteries.
- **Only administrators change what is recorded and delete history.** Every approved client can see it, as with configuration ([ADR 0007](../../docs/decisions/0007-administrators-change-configuration-and-user-tags.md)). On a port that is not recorded, the clock offers an administrator to start.
- **The clock opens a wide window over the page,** with hour, day, week, month and year, and arrows to go back. It follows what happens now, and has a web address of its own.
- **Numbers are a graph,** with the lowest and highest values where entries are compacted. True, false and choices are a coloured band. Events and texts are a list. It is seen when F1 was not running.
- **SVG drawn by ourselves, or D3.** The owner is fine with either, and expects D3 to be useful in several places.
- **The three policies and their limits** stay as the design has them.

## Decided while the owner was away

By the assistant, 2026-12-24, to be looked at by the owner:

- What an entry is, and that F1 also saves what it could not know: [ADR 0010](../../docs/decisions/0010-history-holds-changes-and-what-is-not-known.md).
- The limits that apply to all recordings are fields of each policy, `eachDay` among them, and not a setting beside the policies. A recording is exempted by giving its policy a higher age.
- What is suggested for a shared type, such as `on` of a lamp, is written in the framework SDK.
- History is deleted for a whole port or a whole object, and not for a period.

## Out of scope

- Policies that users add themselves.
- What somebody asked an input for. Only outputs and events are recorded.
- History from Home Assistant, and a history browser. Both are under "Next" in the [plan](../README.md#next).

## Tickets

| Ticket | Status |
| --- | --- |
| [01 A storage for history](tickets/01-a-storage-for-history.md) | Done |
| [02 What is recorded](tickets/02-what-is-recorded.md) | Done |
| [03 Asking for history](tickets/03-asking-for-history.md) | Done |
| [04 What the home records](tickets/04-what-the-home-records.md) | Done |
| [05 The clock and its window](tickets/05-the-clock-and-its-window.md) | Done |
| [06 Choosing it in the Explorer](tickets/06-choosing-it-in-the-explorer.md) | Done |
| [07 Nothing lost with the connection](tickets/07-nothing-lost-with-the-connection.md) | Done |
| [08 Check and clean up](tickets/08-check-and-clean-up.md) | Done |
| [09 Recording a whole object or type](tickets/09-recording-a-whole-object.md) | Done |
