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

## Out of scope

- What somebody asked an input for. Only outputs and events are recorded.
- History from Home Assistant, and a history browser. Both are under "Next" in the [plan](../README.md#next).

## Tickets

| Ticket | Status |
| --- | --- |
| Written when the part starts | Not started |
