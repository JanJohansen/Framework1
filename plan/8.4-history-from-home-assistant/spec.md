# Spec: history from Home Assistant

Home Assistant has recorded the home since before F1 did. This part fetches that history, so that F1 also has the time before it was installed, and the time when it was not running.

[History in the Core DB](../../docs/design/core-db.md#history) · [The Home Assistant plugin](../../docs/design/home-assistant.md)

## Decisions

The owner agreed to these, 2026-12-26:

- **Every output of Home Assistant that F1 records gets it,** without marking them one by one. What is not recorded gets nothing.
- **It is fetched by itself,** when an output begins to be recorded, and after F1 has not been running. There is also a button in Recording for fetching it again.
- **As far back as Home Assistant has it,** but no longer than the policy of the output keeps it.
- **What F1 has recorded itself is kept,** and only what F1 does not know is filled.

## Proposal

Not agreed yet. The [questions](../questions.md#84-history-from-home-assistant) are what the owner has to decide. The facts behind it are in the [research](../../docs/research/home-assistant.md#history).

**What F1 will have afterwards**

| | The last 10 days | Before that |
| --- | --- | --- |
| Numbers with statistics, 137 of 152 | Every change | One for each hour, and one for each day when it is older than a year. Back to April 2024 at the most |
| Booleans, choices, lamps, events, and the other numbers | Every change | Nothing, since Home Assistant has nothing |

It is estimated to take about 170 MB: 100 for the last 10 days, nearly all from the Shelly devices, and at most 70 for what is older. F1 records 11 MB a day by itself.

**How it works**

1. A plugin says that it can give history from before.
2. F1 goes through its outputs that are recorded, and finds the times in which it knows nothing, but no further back than the policy keeps.
3. F1 asks the plugin for one output and one of these times. The plugin asks Home Assistant in pieces of 6 hours with a pause between them, and answers with entries as they are in the history of F1. What F1 knows itself is never replaced.
4. F1 remembers what it has asked for, also when there was nothing, so that it does not ask again after each start. The button in Recording makes it ask again.

- **It goes on where it was** after a restart of F1 or of Home Assistant.
- **It starts nothing.** An event from before goes only into the history, and no flow hears it.
- **When F1 has been off for more than 10 days,** the oldest part of the gap has numbers for each hour, and nothing for the rest.
- **What Home Assistant did not know either** stays unknown.
- **The plugin may send three more commands to Home Assistant,** and all of them only read.

**What is difficult:** the history of F1 is made for adding at the end, and what is summed up is always before the rest. Both must change so that something can be put in between. It is built and tested first, without Home Assistant.

## Tickets

The rest are written when the proposal is agreed.

| Ticket | Status |
| --- | --- |
| [01 What Home Assistant can give](tickets/01-what-home-assistant-can-give.md) | In progress, waits for the [answers of the owner](../questions.md#84-history-from-home-assistant) |
