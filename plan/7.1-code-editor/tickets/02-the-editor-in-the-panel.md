# 02: The editor in the panel

**What to build:** The code of a script is written in Monaco in the panel on the right.

**Blocked by:** 01

- [x] It is loaded when a script is selected for the first time, and not before
- [x] The plain field is there until then, and if it cannot be loaded
- [x] It suggests the ports of the script and what each can do, also right after a port has been added or renamed
- [x] Plain data, events and calls without a value, `log`, timers, `fetch`, `Bun` and imported modules are not taken for mistakes, and `document` is
- [x] What changes the code from outside, such as a renamed port, an inserted snippet or another version of the type, is seen in it, and the cursor stays where it makes sense
- [x] Ctrl+Z undoes in the code, and the keys of the drawing do nothing in it
- [x] It follows the colours of the page, light and dark
- [x] Without the right to change the flow, the code can be read and not changed
