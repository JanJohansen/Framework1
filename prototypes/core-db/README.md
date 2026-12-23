# Prototype: Core DB performance

Throwaway code. It answers two questions from `docs/investigations.md`:

- `bun indexes.ts`: which index design finds the affected live queries fast enough, with 1,000 and 100,000 objects?
- `bun sqlite.ts`: how fast can changes and history be saved without delaying live updates? Writes scratch databases to `dist/`, which can be deleted.

The results are in `docs/research/core-db-performance.md` on the branch `design/core-db`.

`sqlite.ts` ends by comparing saved entries with created entries. The difference of 30,000 is expected: those belong to the comparison run that saves nothing.

`indexes.ts` takes some minutes, mostly because it checks every result against all objects.
