# 01: A storage for history

**What to build:** A part of the Core DB that keeps entries in a file of its own and on a thread of its own, compacts and deletes them as they age, and answers questions about a period.

**Blocked by:** Nothing

- [x] A prototype has measured how SQLite does when entries are compacted and deleted while others are saved. The result is in [the research](../../../docs/research/core-db-performance.md#compacting-while-saving)
- [ ] A state is saved when it changes, and an event each time
- [ ] What F1 could not know is a gap, also when F1 itself has not run, and a gap in which nothing changed is removed
- [ ] Entries are compacted into hours and days, and deleted, as the ages of a policy say. Averages are weighted by time
- [ ] A period can be read as it is, or compacted to a highest number of entries
- [ ] The history of a port or of an object can be deleted
- [ ] The benchmark in the repo measures the real storage
