# 14: Faster answers to new queries

**What to build:** A new query with up to 1,000 matches is answered within 10 ms, also when its conditions are common. The [benchmark](../../../packages/core-db/benchmark/results.md) showed that this target is missed.

**Blocked by:** 13

**Status:** done

**Design:** [performance](../../../docs/core-db.md#performance)

The first result, on a fast computer with 100,000 objects:

| New query | Median | 99% | Slowest |
| --- | --- | --- | --- |
| Like those of a page | 0.97 ms | 7.3 ms | 8.9 ms |
| 1,000 matches | 6.1 ms | 12 ms | 15 ms |
| 1,000 matches among 10,000 candidates | 56 ms | 105 ms | 140 ms |

Nothing else can be answered in the meantime. A home of the size it has now, with about 1,000 objects, does not notice it.

- [x] A new query with 1,000 matches is answered within 10 ms in 99% of cases
- [x] So is one that has to look through 10,000 candidates, or the owner has accepted a higher number for it
- [x] The other measurements have not become slower
- [x] The new result is saved

**Tried already:** `find` in `packages/core-db/src/queries.ts` makes a list of everything that each candidate can be found by, only to check the few conditions of the query. As an experiment, it looked the candidate up in `idsByTerm` for each condition instead, which is a change of two lines. All tests of the hub passed, and the same three rows became:

| New query | Median | 99% | Slowest |
| --- | --- | --- | --- |
| Like those of a page | 0.15 ms | 0.91 ms | 1.3 ms |
| 1,000 matches | 1.2 ms | 2 ms | 4 ms |
| 1,000 matches among 10,000 candidates | 6.9 ms | 11 ms | 12 ms |

The experiment was undone. It ran once, so the last row may end up on either side of the target.

## Comments

Built 2026-12-23, like the experiment, but each condition finds its sets in the index only once for the whole query, and the rarest condition is not checked again. No higher number has to be accepted. The [saved result](../../../packages/core-db/benchmark/results.md):

| New query | Median | 99% | Slowest |
| --- | --- | --- | --- |
| Like those of a page | 0.14 ms | 0.81 ms | 1.1 ms |
| 1,000 matches | 1.1 ms | 2 ms | 2.9 ms |
| 1,000 matches among 10,000 candidates | 2.9 ms | 5 ms | 6.6 ms |

Two runs that were not saved showed the same, with 8.9 ms as the slowest of all.

**The other measurements are as before.** In the saved result, 99% for new values is lower than in the first one, 86,000 changes per second and not 150,000. That is chance: a new value does not use the changed code, and the two other runs gave 149,000 and 151,000.

No test was added, since what a query finds has not changed, and a time limit in `bun test` would fail by chance on a busy computer. 3,000 random queries were compared once with a check of every object, and all were the same.
