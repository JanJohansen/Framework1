# 13: Core DB benchmark

**What to build:** One command measures the Core DB against the targets in the design and saves the result, so that everyone can see if it becomes slower.

**Blocked by:** 04

**Status:** done

**Design:** [performance](../../../docs/core-db.md#performance), [the prototype's measurements](../../../docs/research/core-db-performance.md)

- [x] The benchmark uses the interface of the Core DB directly, with 100,000 objects and 1,000 different open queries
- [x] It measures changes per second, the time to answer a new query with up to 1,000 matches, and the time from a change to the affected queries
- [x] The result shows the median, the 99th percentile and the slowest, next to the target
- [x] Each result is saved in the repo with the date, the commit and the computer's processor, memory and system, but not its name
- [x] It is not part of `bun test`
- [x] The first result is saved. If a target is missed, the owner is told, and it is written down as a ticket

## Comments

Built 2026-12-23. The command is `bun run benchmark`, and takes about half a minute. The code and the [results](../../../packages/core-db/benchmark/results.md) are in `packages/core-db/benchmark`. `bun test` only checks that it runs, with a home of 500 objects, and that the result is written correctly.

**One target is missed:** a new query with 1,000 matches takes up to 15 ms, and up to 140 ms when it has to look through 10,000 candidates. This is [ticket 14](14-faster-new-queries.md).

The speeds are 5 to 28 times the target. Only the slowest group of 100 changes was a little below it, because a single pause of a few milliseconds counts for much in so small a group.

The benchmark was tried once before the first saved result, with more repeats. It then took 86 seconds and showed the same picture.
