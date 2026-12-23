# Issue tracker: files in this repo

Specs and tickets are Markdown files in `work/`. GitHub Issues and pull requests are not used, since the project has one contributor. GitHub only holds a copy of the repo.

Agreed designs do not go in `work/`. They stay in `docs/`, and a spec links to them.

## Conventions

- Each part of a step in the [plan](../plan.md) has a folder: `work/<step>.<part>-<slug>/`, such as `work/5.1-main-frame-and-admin/`
- The spec is `spec.md` in that folder
- Each ticket is a file of its own: `tickets/<NN>-<slug>.md` in that folder, numbered from `01` with blockers first
- A line `**Status:**` near the top says how far it is: `not started`, `in progress` or `done`
- A line `**Blocked by:**` near the top lists the numbers of the tickets that must be done first
- Comments are added at the bottom, under the heading `## Comments`
- [`work/README.md`](../../work/README.md) lists every spec and ticket with its status. Whoever changes a status or adds a file updates the list in the same commit

`not started` does not mean that the work may start: the owner still says when.

## When a skill says "publish to the issue tracker"

Create a file in the folder of the part, and the folder if it is missing. Add it to `work/README.md`.

Some skills ask for the label `ready-for-agent`. Write `not started` instead.

## When a skill says "fetch the relevant ticket"

Read the file. The user normally gives its path or number.

## Wayfinding operations

Used by `/wayfinder`. The **map** is a file with one **child** file for each ticket.

- **Map**: `work/<step>-<slug>/map.md`, holding the Notes / Decisions-so-far / Fog body.
- **Child ticket**: `work/<step>-<slug>/tickets/<NN>-<slug>.md`, with the question in the body. A `Type:` line says `research`, `prototype`, `grilling` or `task`, and a `Status:` line says `claimed` or `resolved`.
- **Blocking**: a `Blocked by:` line near the top. A ticket is unblocked when every file it lists is `resolved`.
- **Frontier**: the files that are open, unblocked and unclaimed. The lowest number wins.
- **Claim**: set `Status: claimed` and save before any work.
- **Resolve**: add the answer under `## Answer`, set `Status: resolved`, then add a short summary with a link to the map's Decisions-so-far.
