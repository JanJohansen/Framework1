# Code editor design

How the code of a script is written in the [flow editor](flows.md#the-flow-editor). The owner chose the library, that a mistake does not stop a deploy, and what is in the large window, 2026-12-25. The details here were chosen by the assistant. How far it is built is in the [plan](../../plan/README.md). Terms are defined in the [glossary](../../GLOSSARY.md).

The editor is Monaco, which is the one in VS Code. It was [compared with CodeMirror](../research/code-editor.md).

## Two places for the same code

The code is in the panel on the right, as the other settings of a script are. A button there opens a large window, which fills most of the page:

```
+--------------------------------------------------------------------------+
| Room light                                   Not deployed  [Deploy]   ✕  |
+----------------+-------------------------------------+-------------------+
| Inputs         | 1  function setup() {               | Log               |
|  temperature   | 2    inputs.temperature.onChange(   | 14:02:11 Too warm |
|  limit = 25    | 3      (value) => {                 | 14:01:40 Started  |
| Outputs        | 4        ...                        |                   |
|  tooWarm       |                                     |                   |
| How to write … |                                     |                   |
+----------------+-------------------------------------+-------------------+
```

- **On the left are the ports,** where they can be added, changed and removed, with their default values. The instructions and snippets are below them.
- **The code is in the middle,** and gets the space that is left.
- **On the right is the log,** so that a wide screen shows both the code and what it does. An error of the node is above it.
- **When the window is too narrow for three columns,** the log is below the code.
- **"Deploy" is in the window too,** so that a script can be changed and tried without closing it. It deploys the whole flow, as the button in the bar does.
- **There is one editor, which moves** between the panel and the window. The cursor and what can be undone are therefore kept. The log keeps its lines as well.
- **Escape closes what the editor has open first,** such as a list of suggestions, and the window only when there is nothing else to close.

## What it knows about a script

The ports are described to TypeScript from the settings of the script, and again when they change.

| In the settings | In the code |
| --- | --- |
| An input that is a number | `inputs.limit.value` is `number \| undefined`, and `onChange` and `onSet` give a `number` |
| An output that is a boolean | `outputs.tooWarm.value` is a `boolean` that can be set |
| An event | `outputs.wasReset.emit(…)`, with a value only if the event carries one |
| A call | `calls.reset.onCall(…)`, in the same way |
| Plain data | `any`, since nobody knows what comes |

- **What else a script can use is described too:** `log`, `console`, timers and `fetch`. What belongs to a page, such as `document`, is not, since a script runs on the server.
- **`Bun`, `process` and imported modules are allowed but not checked.** Their descriptions are large, and few scripts need them.
- **Names and descriptions of ports in the code** are those of the settings. A port that is [renamed](script-types.md#renaming-a-port) there is renamed in the code, as before. Renaming it in the code does not change the port.

## Mistakes

- **A mistake is underlined,** and says why when it is pointed at.
- **It is also shown at the node, and in the list of problems of the flow,** with the line and the text.
- **It never stops a deploy.** The check is stricter than what is needed to run. A mistake in the code is therefore shown differently from a problem that does stop the flow.
- **It is known only for scripts that have been opened** since the page was loaded, because the checker comes with the editor. A script that nobody opened says nothing about mistakes. When it runs, its errors are shown as before.

## Loading

- **The editor is loaded when a script is selected for the first time,** and never by a page without one. It is about 2.8 MB compressed.
- **Until then, and if it cannot be loaded,** the code is in a plain field that works as before.
- **Its styles are loaded with it,** and not with every page.
- **The checker runs in a thread of its own** in the browser, so the page does not wait for it.

The compiler of F1 must be able to do two things for this, which every plugin then can use: threads get an address in the folder of the plugin, and styles that belong to a part that is loaded later are loaded with that part.

## Keys and rights

- **Ctrl+Z in the code undoes in the code.** Outside of it, it undoes in the drawing.
- **The keys of the drawing do not work in the code,** such as Delete and Ctrl+C.
- **Ctrl+M decides whether Tab indents or leaves the code,** for those who use only the keyboard.
- **Without being an administrator, or on a phone,** the code can be read and not changed.
