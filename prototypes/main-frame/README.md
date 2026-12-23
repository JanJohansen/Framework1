# PROTOTYPE: the main frame

Throwaway code. Never merge this branch. It answers two questions:

1. How should the main frame look: navigation, panels, title, toolbar and footer? There are two versions, `?variant=A` and `?variant=B`.
2. Can F1 give plain buttons, fields and tables in the slots of a plugin a common look, while a plugin is still free to look entirely different?

```
bun install
bun start        # http://localhost:4180
bun build.ts     # then: bun check.ts A, bun check.ts B and bun check.ts styles, which can run at once
```

Every plugin in `plugins/` is built separately and loaded while the page runs. The data is made up, and nothing is saved.
