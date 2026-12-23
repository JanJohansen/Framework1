# PROTOTYPE: the main frame

Throwaway code. Never merge this branch. It answers two questions:

1. How should the main frame look: navigation, panels, title, toolbar and footer? There are four versions: `?variant=A`, `B`, `C` and `D`. C is made from what the owner liked in the first two, and D from what they said about C.
2. Can F1 give plain buttons, fields and tables in the slots of a plugin a common look, while a plugin is still free to look entirely different?

```
bun install
bun start        # http://localhost:4180
bun build.ts     # then: bun check.ts A, bun check.ts B, bun check.ts C, bun check.ts D, bun check.ts tools and bun check.ts styles, which can run at once
```

Every plugin in `plugins/` is built separately and loaded while the page runs. The data is made up, and nothing is saved.
