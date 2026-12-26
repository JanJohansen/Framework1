# Spec: history from Home Assistant

Home Assistant has recorded the home since before F1 did. This part fetches that history, so that F1 also has the time before it was installed, and the time when it was not running.

[How F1 fetches earlier history](../../docs/design/core-db.md#earlier-history) · [The messages](../../docs/design/protocol.md#earlier-history) · [What the Home Assistant plugin gives](../../docs/design/home-assistant.md#earlier-history) · [The facts behind it](../../docs/research/home-assistant.md#history)

## What it does

| | The last 10 days | Before that |
| --- | --- | --- |
| Numbers with statistics, 137 of 152 | Every change | One for each hour, and one for each day when it is older than a year. Back to April 2024 at the most |
| Booleans, choices, lamps, events, and the other numbers | Every change | Nothing, since Home Assistant has nothing |

[Tried on the real home](../../docs/research/home-assistant.md#fetching-all-of-it), it took 11 minutes and 159 MB, and 2 minutes since ticket 10. Most of the room is for the last 10 days of the Shelly devices. F1 records 11 MB a day by itself.

## Decisions

The owner agreed to all of these, 2026-12-26:

- **Every output of Home Assistant that F1 records gets it,** without marking them one by one. What is not recorded gets nothing.
- **It is fetched by itself,** when an output begins to be recorded, and after F1 has not been running. There is also a button in Recording for fetching it again.
- **As far back as Home Assistant has it,** but no longer than the policy of the output keeps it.
- **What F1 has recorded itself is kept,** and only what F1 does not know is filled.
- **F1 asks the plugin,** and the plugin only answers. F1 knows what is recorded, what is missing and how long it is kept. Another plugin can give its history in the same way.
- **The Shelly devices are fetched with every change too,** as the policy for numbers says.
- **A meter has only its reading at the end of each hour** in the old history. For such an hour, the reading before is the lowest, the reading after is the highest, and the middle is the average. When the meter has begun again from zero, only the new reading counts.
- **A graph does not show what came from Home Assistant,** since it is the same value from the same place. Recording says how far the fetching is, and what could not be fetched.
- **It starts nothing.** An event from before goes only into the history, and no flow hears it.
- **The plugin may send more commands to Home Assistant** that only read history.

## Out of scope

- Statistics of Home Assistant that belong to no entity
- Fetching for one object alone. The button is for everything

## Tickets

| Ticket | Status |
| --- | --- |
| [01 What Home Assistant can give](tickets/01-what-home-assistant-can-give.md) | Done |
| [02 Putting something in between](tickets/02-putting-something-in-between.md) | Done |
| [03 F1 asks a plugin](tickets/03-f1-asks-a-plugin.md) | Done |
| [04 The plugin answers](tickets/04-the-plugin-answers.md) | Done |
| [05 How far the fetching is](tickets/05-how-far-the-fetching-is.md) | Done |
| [06 On the real home](tickets/06-on-the-real-home.md) | Done |
| [07 A lamp keeps its colour temperature](tickets/07-a-lamp-keeps-its-colour-temperature.md) | Done |
| [08 How far the fetching has come](tickets/08-how-far-the-fetching-has-come.md) | Done |
| [09 Every output keeps its last value](tickets/09-every-output-keeps-its-last-value.md) | Done |
| [10 As fast as Home Assistant allows](tickets/10-as-fast-as-home-assistant-allows.md) | Done |
