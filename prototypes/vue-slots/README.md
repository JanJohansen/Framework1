# PROTOTYPE: slots across plugins

Throwaway code. It answers one question: can plugins that are built separately fill each other's slots with Vue's normal slot syntax? The answer is yes. The findings are in `docs/research/slots-across-plugins.md` on the main line. Never merge this branch.

```
bun install
bun start             # each plugin built separately, on three versions of Vue
bun start:separate    # one plugin on its own Vite server, one installed while the page is open
bun install.ts        # F1 compiles the plugins itself, with its own version of Vue
bun fallback.ts       # plugins that run in their own Vue, but still fill the slots
```

Then open http://localhost:4179. The page checks itself. `bun start` shows the result at the bottom, and both write it to `results.json` or `results-separate.json`.

`start:separate` edits `plugin-lamp-old/LampNode.vue` for a moment to test live updates, and then restores it.
