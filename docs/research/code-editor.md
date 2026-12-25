# Code editor for scripts

Research and a trial, 2026-12-25, for [investigation 10](README.md): which library should show and check the code of a script, Monaco or CodeMirror?

**Both work in F1, and Monaco is recommended.** It gives the most with the least code of our own. CodeMirror takes less than half the space.

## How it was tried

A small UI for each was compiled with F1's own compiler for the UI of plugins, and opened in Edge. The script had one input and one output, which were described to TypeScript, and a mistake: a text was given to a boolean output. Versions: Monaco 0.58.0, and CodeMirror 6 with `@valtown/codemirror-ts` 2.3.1, `@typescript/vfs` 1.6.6 and TypeScript 5.9.3. The trial was thrown away.

| | Monaco | CodeMirror |
| --- | --- | --- |
| Suggests the ports of the script | Yes | Yes |
| Underlines the mistake | Yes, and says why when it is pointed at | The same |
| Open, from a click on this computer | 0.3 s | 0.3 s |
| The mistake is found | 0.7 s after that click | 1.1 s, which includes the time that the trial took to write something |
| Size as files | 12.0 MB | 4.5 MB |
| Size when compressed | 2.8 MB | 1.2 MB |
| Packages that F1 would depend on directly | 1 | About 8, and one that connects it to TypeScript from a smaller company |
| Licences | MIT | MIT, and ISC for the one from Val Town |
| Feels like | VS Code, with its keys, search, renaming and list of commands | A lighter editor, where such things are added one by one |
| Look | Themes of its own, whose colours can be set | Follows the styles of the page more easily |

Most of the size of both is TypeScript itself, which runs in a thread of its own in the browser. The times are single runs on one fast computer, so small differences mean nothing.

## What F1 needs for either

- **It is loaded only when a script is opened.** The compiler of F1 already divides a UI like that.
- **The addresses of threads must be put right.** The compiler makes them begin with `/assets/`, where F1 has nothing, instead of with the folder of the plugin. The trial got around it.
- **The ports must be described to TypeScript** from the settings of the script, and again when they change.

## What only Monaco needs

- **Its styles must be loaded with it.** The compiler puts all styles of a UI in its first file, so 0.4 MB would be loaded with every page.
- **What is described to it counts for the whole page.** Only one script can therefore be edited at a time, which is how the flow editor works.

Its styles work inside the [limits that F1 gives those of a plugin](../design/main-frame.md#common-look).

## Not tried

Firefox and Safari, a slow computer, a light theme, and both the panel and a large window with the same code.

## Sources

[Changes in Monaco](https://github.com/microsoft/monaco-editor/blob/main/CHANGELOG.md), where 0.56 made it possible to load only parts of it · [codemirror-ts](https://github.com/val-town/codemirror-ts)
