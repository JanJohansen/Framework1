# 01: Configuration from plugins

**What to build:** A plugin describes configuration for its objects and types, and is told what an administrator has chosen.

**Blocked by:** nothing

- [x] `config` can be described with `defineType` and `definition`, with defaults and secret texts, and the editor checks it
- [x] It reaches F1, and the property editor shows it
- [x] `onConfig` gives the owner the values with the defaults filled in, at first and after each change

**As built:** The owner gets its configuration from the hub, always as a whole, when it has announced an object and after each change. Reading its own object would not do, since a secret text is then hidden. If `onConfig` fails, the text is in the output `error`. A configuration field can also have a name.
