# 13: Core DB benchmark

**What to build:** One command measures the Core DB against the targets in the design and saves the result, so that everyone can see if it becomes slower.

**Blocked by:** 04

**Status:** ready-for-agent

**Design:** [performance](../../../docs/core-db.md#performance), [the prototype's measurements](../../../docs/research/core-db-performance.md)

- [ ] The benchmark uses the interface of the Core DB directly, with 100,000 objects and 1,000 different open queries
- [ ] It measures changes per second, the time to answer a new query with up to 1,000 matches, and the time from a change to the affected queries
- [ ] The result shows the median, the 99th percentile and the slowest, next to the target
- [ ] Each result is saved in the repo with the date, the commit and the computer's processor, memory and system, but not its name
- [ ] It is not part of `bun test`
- [ ] The first result is saved. If a target is missed, the owner is told, and it is written down as a ticket
