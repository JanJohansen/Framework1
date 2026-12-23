# 14: Faster answers to new queries

**What to build:** A new query with up to 1,000 matches is answered within 10 ms, also when its conditions are common. The [benchmark](../../../packages/core-db/benchmark/results.md) showed that this target is missed.

**Blocked by:** 13

**Status:** ready-for-agent

**Design:** [performance](../../../docs/core-db.md#performance)

The first result, on a fast computer with 100,000 objects:

| New query | Median | 99% | Slowest |
| --- | --- | --- | --- |
| Like those of a page | 0.97 ms | 7.3 ms | 8.9 ms |
| 1,000 matches | 6.1 ms | 12 ms | 15 ms |
| 1,000 matches among 10,000 candidates | 56 ms | 105 ms | 140 ms |

Nothing else can be answered in the meantime. A home of the size it has now, with about 1,000 objects, does not notice it.

- [ ] A new query with 1,000 matches is answered within 10 ms in 99% of cases
- [ ] So is one that has to look through 10,000 candidates, or the owner has accepted a higher number for it
- [ ] The other measurements have not become slower
- [ ] The new result is saved

**Tried already:** `find` in `packages/core-db/src/queries.ts` makes a list of everything that each candidate can be found by, only to check the few conditions of the query. As an experiment, it looked the candidate up in `idsByTerm` for each condition instead, which is a change of two lines. All tests of the hub passed, and the same three rows became:

| New query | Median | 99% | Slowest |
| --- | --- | --- | --- |
| Like those of a page | 0.15 ms | 0.91 ms | 1.3 ms |
| 1,000 matches | 1.2 ms | 2 ms | 4 ms |
| 1,000 matches among 10,000 candidates | 6.9 ms | 11 ms | 12 ms |

The experiment was undone. It ran once, so the last row may end up on either side of the target.
