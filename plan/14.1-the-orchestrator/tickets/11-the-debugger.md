# 11: The debugger

**What to build:** the time line and the inspector, as in [What is seen](../../../docs/design/orchestrator.md#what-is-seen).

**Blocked by:** 09, 10

- [x] There is a row for each agent, which can be moved in time and zoomed
- [x] The inspector shows all about an entry: the message, the tool with its arguments and result, or the request with its instructions, tokens and time
- [x] Messages and commands are filters
- [x] What a harness does not tell is shown as "not known"
- [x] What is selected here is selected in the view of the agent, and is in the address
- [x] A long log stays quick, since only what is seen is read

## As built

- **The address has the entry and the types that are shown,** such as `#/orchestrator/debugger/12:show=message-tool`. The period is not in it, but the time line opens where the entry is.
- **It moves along with the time** until somebody drags it or goes back. "Now" lets it follow again. When nothing has happened for a while, it opens at the last thing that did.
- **It is zoomed with the buttons, or with Ctrl and the wheel,** and moved by dragging or with Shift and the wheel. The wheel alone scrolls, as everywhere else.
- **The inspector leads to the entry in the conversation,** and the time of each message there leads back.
- **Only the period that is seen is read,** without the long texts and at most 2,000 entries. The page says so when there are more. With 50,000 entries in the log, a period of five minutes was read in 30 ms, and one entry with all about it in 0.3 ms.
