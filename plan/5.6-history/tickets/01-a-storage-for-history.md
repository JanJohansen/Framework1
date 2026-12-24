# 01: A storage for history

**What to build:** A part of the Core DB that keeps entries in a file of its own and on a thread of its own, compacts and deletes them as they age, and answers questions about a period.

**Blocked by:** Nothing

- [x] A prototype has measured how SQLite does when entries are compacted and deleted while others are saved. The result is in [the research](../../../docs/research/core-db-performance.md#compacting-while-saving)
- [x] A state is saved when it changes, and an event each time
- [x] What F1 could not know is a gap, also when F1 itself has not run, and a gap in which nothing changed is removed
- [x] Entries are compacted into hours and days, and deleted, as the ages of a policy say. Averages are weighted by time
- [x] A period can be read as it is, or compacted to a highest number of entries
- [x] The history of a port or of an object can be deleted
- [x] The benchmark in the repo measures the real storage

**As built:**

- The history of an event also tells when F1 could hear it again after a gap.
- A deleted history begins again with what holds now.
- In tests, and whenever the Core DB has no file, history is in memory and nothing is compacted.
