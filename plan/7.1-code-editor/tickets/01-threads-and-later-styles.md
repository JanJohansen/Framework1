# 01: Threads and later styles in a UI

**What to build:** The UI of a plugin can use a thread in the browser, and a part of it that is loaded later brings its own styles. Every plugin can use both.

**Blocked by:** None

- [x] A thread is found in the folder of the plugin, and works
- [x] A part that is loaded later has its styles in its own file, and they are put on the page when it is loaded
- [x] Those styles too count only in the places of the plugin
- [x] Both work while the plugin is edited

**As built:** all finished files of a UI are in one folder without folders in it. Windows otherwise refuses to move it to its place while `bun run dev` runs, since that watches the folders.
