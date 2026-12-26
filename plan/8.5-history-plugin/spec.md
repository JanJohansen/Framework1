# Spec: a history plugin

A page of its own for history, with two parts: one where an administrator decides what is recorded and sees how much room it takes, and one for looking at what has been recorded, with several values in one drawing, events beside them, and zoom. The owner asked for it, and for it to be built before the details are discussed, 2026-12-26.

[Design](../../docs/design/history.md) · [History in the Core DB](../../docs/design/core-db.md#history)

## What it does

- **Browse** shows up to eight outputs of any objects below the same axis of time. Numbers with the same unit share a graph, true and false and choices are bands, and events are marks. One zooms by dragging over a part of it.
- **Recording** lists every object with what is recorded of it, how much room that takes, and how much it is expected to take. What is recorded is chosen there for an object, or for one output of it.
- **Policies** has what applies to everything: how much room it takes, the ages of the policies, how far earlier history has been fetched, who decides, and the choice for a whole type. It was a part of Recording until the owner found that too busy, 2026-12-26.
- The history window of the Explorer leads to the browser.

## Decisions

By the owner, 2026-12-26:

- **At least two parts,** one for configuring what is recorded, and one for browsing it. They could be tabs.
- **How much room it takes,** and an estimate of how much it will take, are in the part for configuring.
- **It is built first and adapted afterwards.** What the assistant chose is under "Chosen by the assistant".
- **The switches in Admin say "Enabled"** and are on from the start, instead of "Disabled".

After trying it, 2026-12-26:

- **The policy follows from the type of value,** and a choice is only recorded or not. See [ADR 0016](../../docs/decisions/0016-a-policy-follows-from-the-type-of-value.md).
- **An event follows the policy of its data,** and one without data that of booleans.
- **Numbers can be in the log too,** with a switch that is off from the start. The export has what the log shows.
- **Times, dates and units are written in one way in all of F1.** See [the main frame](../../docs/design/main-frame.md#times-dates-and-units).

## Chosen by the assistant

To be looked at by the owner:

- **The core keeps the recording, the storage, the policies and the answers.** The plugin is only pages. What was missing in the core is an overview of everything that is recorded, with its size, which is new. See [the split](../../docs/design/history.md#what-is-where).
- **The Explorer keeps its clock and the window** for one output, also with how that output is recorded, since one wants it where the value is. The card "Recording" in its tab Configuration has moved to the plugin.
- **The switches of the clients in Admin** are reversed too, so that the two tables work alike.

## Out of scope

- Policies that users add themselves, and deleting only a period.
- Saving a selection of outputs under a name. The address can be kept as a bookmark until then. The owner has asked for [saved views](../README.md#later) as a later task.
- History from Home Assistant, which is part 8.4.

## Tickets

| Ticket | Status |
| --- | --- |
| [01 Enabled instead of disabled](tickets/01-enabled-instead-of-disabled.md) | Done |
| [02 What is recorded, and its size](tickets/02-what-is-recorded-and-its-size.md) | Done |
| [03 Choosing what is recorded](tickets/03-choosing-what-is-recorded.md) | Done |
| [04 Browsing what is recorded](tickets/04-browsing-what-is-recorded.md) | Done |
| [05 From the Explorer to the browser](tickets/05-from-the-explorer.md) | Done |
| [06 Check and clean up](tickets/06-check-and-clean-up.md) | Done |
| [07 A compact log that can be exported](tickets/07-a-compact-log-with-export.md) | Done |
| [08 Filtering by the type of value](tickets/08-filter-by-type-of-value.md) | Done |
| [09 Policies that follow the type of value](tickets/09-policies-that-follow-the-type.md) | Done |
| [10 Times, dates and units](tickets/10-times-dates-and-units.md) | Done |
| [11 Numbers in the log](tickets/11-numbers-in-the-log.md) | Done |
| [12 A line at midnight](tickets/12-a-line-at-midnight.md) | Done |
| [13 A tab for the policies](tickets/13-a-tab-for-the-policies.md) | Done |
