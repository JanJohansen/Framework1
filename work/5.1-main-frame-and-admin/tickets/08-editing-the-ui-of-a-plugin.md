# 08: Editing the UI of a plugin

**What to build:** A plugin author changes a component while `bun run dev` is running, and sees it at once without losing the state of the page.

**Blocked by:** 07

**Status:** done

**Design:** [compiling](../spec.md#compiling-the-ui-of-plugins), [developing plugins](../../../docs/architecture.md#developing-and-deploying-plugins-separately)

- [x] Vite serves the UI of the plugins in this repo, and an edit is shown at once
- [x] The state of the rest of the page is kept
- [x] There is still one copy of Vue and one connection
- [x] The finished page works as before

## Comments

Built 2026-12-23. Vite could already do this after ticket 07, so what is new is the proof: a part of the browser test, `editing`, that starts F1 as `bun run dev` does, edits a made-up plugin on the disk, and looks at the page.

| What is edited | What is kept |
| --- | --- |
| The Vue template or the style of a component | Everything, also the state of that component |
| The script of a component, or a file that it uses | Everything except the state of that component |
| The entry point of the UI, `index.ts` | Nothing. The page is loaded again by itself |

- **Starting F1 for development moved** from `main.ts` to `development.ts`, so that the test starts the same thing.
- **The test and a running `bun run dev` can be used at the same time.** Each has its own folder for what Vite prepares. They shared one at first, and it turned out in ticket 11 that they threw away each other's files.
