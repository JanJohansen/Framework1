# Core DB performance

Result of a prototype, 2026-12-23. There were two questions: which index design finds the affected live queries fast enough, and how fast can data be saved without delaying live updates?

**The targets can be met with simple means**, in TypeScript and in one process, as long as history is saved on a thread of its own. The code is on the branch `prototype/core-db`, in `prototypes/core-db`.

Measured with Bun 1.4.2 on Windows 11, Intel Core i9-10900K, 96 GB of memory and an NVMe disk. This is a fast computer. A small home server will be slower.

## Indexes and live queries

Every object is described by a set of short texts, such as `type:lamp@1`, `tag:room=kitchen` and `state:on=true`. An index gives the objects for each text. A new query starts with its rarest condition and checks the others on those objects.

Three ways of finding the open queries that a change affects were compared, with 1,000 open queries:

| Design | How it works |
| --- | --- |
| Every query | Each change is checked against all open queries |
| By changed value | A query is registered under all its conditions. A change checks the queries that mention the old or the new value |
| By rarest condition | A query is registered only under its rarest condition. A change checks the queries registered under something the object has |

"Mixed" is a mix of rooms, types and states. "Same state" is the hard case, where all 1,000 queries depend on the state that keeps changing.

| Changes per second | 1,000 objects, mixed | 1,000 objects, same state | 100,000 objects, mixed | 100,000 objects, same state |
| --- | --- | --- | --- | --- |
| Every query | 12,000 | 13,000 | 5,400 | 8,000 |
| By changed value | 51,000 | 10,000 | 31,000 | 6,200 |
| **By rarest condition** | **98,000** | **107,000** | **145,000** | **233,000** |

It was decided afterwards that queries do not search values for now. The real load on the indexes is therefore lower than in this test, as only changes to types, tags and online status touch them.

The results of all open queries were compared with a check of every object afterwards, and all were correct.

With the chosen design and 100,000 objects:

| | Measured | Target |
| --- | --- | --- |
| One change, 99% of the time | Under 0.02 ms | 10 ms |
| One change, slowest | 16 ms | 10 ms |
| Opening a query with up to 146 matches | Median 0.1 ms, slowest 10 ms | 10 ms |
| Opening a query with 20,000 matches | 23 ms | None |
| 5,000 objects going offline at once | 25 to 28 ms | None |
| Loading all objects | 1 second | None |
| Memory | About 430 MB | None |

The slowest single cases touch or exceed the target. They are rare, but the benchmark should follow them.

## Saving

| | Measured |
| --- | --- |
| Save one user setting, safe against power loss | Median 0.9 ms, slowest 4 ms |
| Save 1,000 changed objects as one batch | 71 ms |
| Save 100,000 objects at once | 0.5 seconds |
| Read 100,000 objects at start | 0.1 seconds |

Saving a user setting before replying therefore costs almost nothing. A batch of 1,000 objects would block live updates for too long, so it must be split up or saved on another thread.

History was tested with 10,000 entries per second on 1,000 ports, added to 5 million earlier entries:

| How it is saved | The server cannot do anything else for |
| --- | --- |
| Same thread, once per second | 224 ms, up to 274 ms |
| Same thread, every 50 ms | 18 ms, up to 80 ms |
| **Own thread, once per second** | **0.04 ms, up to 0.2 ms** |

The separate thread was busy for about a fifth of the time. An entry takes 31 bytes, so 1,000 entries per second is about 2.7 GB per day before compaction. Reading the 100 latest entries of a port takes 0.03 ms.

## Compacting while saving

Measured on 2026-12-24 with a prototype, on the same computer. SQLite was in a file of its own and on a thread of its own, with 1,000 ports and 5 million entries from 40 days. It got 1,000 new entries a second meanwhile, which is about 180 times as many as the home of the owner makes.

| | Median | Slowest |
| --- | --- | --- |
| Compacting 10 days of one port into hours, and deleting them | 1.5 ms | 3.1 ms |
| Saving 250 entries meanwhile, with the wait | 1.2 ms | 2.1 ms |
| What the thread of the server was delayed by | | 2.1 ms |
| Reading a day of one port, 125 entries | Under 0.1 ms | 0.4 ms |
| Reading 30 days of one port, 3,750 entries | 0.7 ms | 0.9 ms |
| Reading 2 million entries of one port | | 341 ms |

- **All 1,000 ports took 1.7 seconds,** and 1.25 million entries were replaced by hourly ones. Compacting is therefore no problem when it is done one port at a time.
- An entry took 27 bytes.
- The file does not become smaller, but the space is used again. Giving 4 MB back to the disk took 7 ms.
- A port with ten changes a second makes 26 million entries in 30 days. Reading them all takes seconds, so such a port should have a policy with a shorter age.

## A port that changes every two seconds

The power, voltage and current of the owner's Shelly devices change this often, which is about 40,000 entries a day for each. Measured on 2026-12-24 with the finished storage, three such ports and 32 days, 3.8 million entries in all. Each answer has at most 500 entries.

| Reading of one port | Time |
| --- | --- |
| An hour | 2 to 5 ms |
| A day | 26 to 29 ms |
| A week | 135 to 149 ms |
| 30 days, 1.2 million entries | 590 to 610 ms |

- This is on the thread of history. Live updates do not wait for it, but other questions about history do.
- An entry took 24 bytes. The owner's home, with about 480,000 entries a day, therefore needs about 11 MB a day, and 340 MB for the 30 days in which every entry is kept.
- If reading a month becomes too slow, hourly entries could be made at once and kept beside the others. Nothing needs it now.

## What was not measured

- Sending messages over the network, and turning them into JSON. Both probably cost more than the indexes.
- A slower computer or disk, and an SD card.
