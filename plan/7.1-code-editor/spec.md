# Spec: the code editor

Whoever writes a script gets an editor that knows the ports of the script, suggests what can be written, and underlines mistakes. The owner approved the design 2026-12-25.

[Code editor design](../../docs/design/code-editor.md) · [Comparison of Monaco and CodeMirror](../../docs/research/code-editor.md) · [Flow design](../../docs/design/flows.md#scripts)

## What it does

- The code of a script is coloured, and the editor suggests its ports and what they can do.
- A mistake is underlined, and is shown at the node and in the list of problems of the flow.
- A large window has the ports on the left, the code in the middle and the log on the right.

## Decisions

By the owner, 2026-12-25:

- **Monaco is the editor.** It is loaded only when a script is opened.
- **A mistake does not stop a deploy.**
- **The log is to the right of the code** in the large window, so that a wide screen shows both.
- **Mistakes are shown only for scripts that have been opened** since the page was loaded.
- **The large window has a "Deploy" button,** which deploys the whole flow.

By the assistant:

- **There is one editor, which moves** between the panel and the window, so that the cursor and what can be undone are kept.
- **The plain field stays** for when the editor cannot be loaded.

## Out of scope

A graph in a node and the property editor of the Explorer in the flow editor, which are the next parts of step 7. Checking what is used from Bun or from imported modules.

## Tickets

| Ticket | Status |
| --- | --- |
| [01 Threads and later styles in a UI](tickets/01-threads-and-later-styles.md) | Done |
| [02 The editor in the panel](tickets/02-the-editor-in-the-panel.md) | Done |
| [03 Mistakes in the flow](tickets/03-mistakes-in-the-flow.md) | Done |
| [04 The large window](tickets/04-the-large-window.md) | Done |
| [05 Check and clean up](tickets/05-check-and-clean-up.md) | Done |
