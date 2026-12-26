# Spec: history from Home Assistant

Home Assistant has recorded the home since before F1 did. This part fetches that history, so that F1 also has the time before it was installed, and the time when it was not running.

[History in the Core DB](../../docs/design/core-db.md#history) · [The Home Assistant plugin](../../docs/design/home-assistant.md)

## Decisions

The owner agreed to these, 2026-12-26:

- **Every output of Home Assistant that F1 records gets it,** without marking them one by one. What is not recorded gets nothing.
- **It is fetched by itself,** when an output begins to be recorded, and after F1 has not been running. There is also a button in Recording for fetching it again.
- **As far back as Home Assistant has it,** but no longer than the policy of the output keeps it.
- **What F1 has recorded itself is kept,** and only what F1 does not know is filled.

## Tickets

The rest are written when the first has shown what is possible.

| Ticket | Status |
| --- | --- |
| [01 What Home Assistant can give](tickets/01-what-home-assistant-can-give.md) | Not started |
