# 05: The page in a real browser

**What to build:** One command tries the finished page in the Edge that is installed on the computer, so that the page can be rebuilt without losing what works today.

**Blocked by:** None (can start immediately)

**Status:** done

**Design:** [testing decisions](../spec.md#testing-decisions)

- [x] A command of its own starts the real server with a made-up Home Assistant and drives Edge without a window. `bun test` does not run it
- [x] No dependency is added
- [x] It tests what the page does today: a new browser waits with its code, is approved with an administrator code, shows the lamps, and turns one on. A lamp that changes by itself changes on the page
- [x] It is divided into parts that run at the same time, each with a browser, a server and saved data of its own, and finishes in less than a minute
- [x] Edge's extensions are off. The browser is closed with a command to itself, and no process or folder is left
- [x] It refuses to start if an earlier browser still uses the port, and each command has a time limit that says what did not answer
- [x] It does not touch the real saved data, the real Home Assistant or the user's own Edge

## Comments

Built 2026-12-23. The command is `bun run test:browser`, and the code is in `apps/server/browser-test`. The first two parts are `approval` and `lamps`, and take about 3 seconds.

Settled while building:

- **Edge chooses a free port itself** and writes it in its profile. An earlier browser can therefore never be in the way, so there is nothing to refuse.
- Each part is a file `<part>.browser.ts`, written with `bun:test`. `bun test` does not find it, because of its name.
- `openPage` gives the page of a new person, with nothing shared with the others. A second device can therefore be tested in the same browser.
- A test fails if the console of a page has a warning or an error.
- A click goes through the mouse, so something that is covered cannot be clicked.
- The made-up Home Assistant is a public entry point of its plugin, `@f1/home-assistant/fake-home-assistant`, since it is used from another package.
- If a part takes too long, it is stopped, and the command closes its browser and removes its files.
