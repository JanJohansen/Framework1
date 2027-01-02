# Results of the Core DB benchmark

Written by `bun run benchmark`, with the latest first. The [targets](../../../docs/design/core-db.md#performance) are for one ordinary computer with 100,000 objects and 1,000 different open queries. A number that misses its target is bold.

Compare only results from the same computer. "99%" is what 99 of 100 stay within. The speeds are measured over 100 changes at a time, so the slowest shows a single pause, and not a speed that lasts.

## 2027-01-02, commit ccb043c with changes that are not committed

Intel(R) Core(TM) i9-10900K CPU @ 3.70GHz, 96 GB of memory. Windows 11 Pro (10.0.26300), Bun 1.4.2.

| | Target | Median | 99% | Slowest |
| --- | --- | --- | --- | --- |
| New values, changes per second | At least 10,000 | 207,727 | 89,606 | **6,002** |
| New rooms and names, changes per second | At least 10,000 | 48,340 | 18,401 | **7,647** |
| From a change to the affected queries, ms | At most 10 | 0.02 | 0.06 | 7.4 |
| New query like those of a page, ms | At most 10 | 0.17 | 1 | 1.2 |
| New query with 1,000 matches, ms | At most 10 | 1.5 | 2.2 | 4.9 |
| New query with 1,000 matches among 10,000 candidates, ms | At most 10 | 4.2 | 6.3 | 8.7 |
| Saving 1,000 entries, ms | At most 100 | 43 | 64 | 72 |
| Compacting 30 days of one port, ms | At most 100 | 3.2 | 26 | 51 |
| Reading the history of a day, ms | At most 10 | 0.09 | 0.16 | 1.1 |
| Reading 60 days as 500 entries, ms | At most 100 | 2.1 | 4.8 | 5.1 |

## 2027-01-02, commit ccb043c

Intel(R) Core(TM) i9-10900K CPU @ 3.70GHz, 96 GB of memory. Windows 11 Pro (10.0.26300), Bun 1.4.2.

| | Target | Median | 99% | Slowest |
| --- | --- | --- | --- | --- |
| New values, changes per second | At least 10,000 | 198,216 | 93,041 | **8,870** |
| New rooms and names, changes per second | At least 10,000 | 42,711 | 16,353 | **7,842** |
| From a change to the affected queries, ms | At most 10 | 0.022 | 0.07 | 6.7 |
| New query like those of a page, ms | At most 10 | 0.16 | 0.83 | 1.2 |
| New query with 1,000 matches, ms | At most 10 | 1.4 | 3.1 | 4.7 |
| New query with 1,000 matches among 10,000 candidates, ms | At most 10 | 5 | 7.4 | **12** |
| Saving 1,000 entries, ms | At most 100 | 45 | **142** | **148** |
| Compacting 30 days of one port, ms | At most 100 | 3 | 25 | 31 |
| Reading the history of a day, ms | At most 10 | 0.092 | 0.14 | 0.76 |
| Reading 60 days as 500 entries, ms | At most 100 | 2 | 4.5 | 4.7 |

## 2026-12-24, commit 68e000c with changes that are not committed

Intel(R) Core(TM) i9-10900K CPU @ 3.70GHz, 96 GB of memory. Windows 11 Pro (10.0.26300), Bun 1.4.2.

| | Target | Median | 99% | Slowest |
| --- | --- | --- | --- | --- |
| New values, changes per second | At least 10,000 | 286,779 | 160,102 | **8,066** |
| New rooms and names, changes per second | At least 10,000 | 55,590 | 26,181 | **7,768** |
| From a change to the affected queries, ms | At most 10 | 0.017 | 0.047 | 6.4 |
| New query like those of a page, ms | At most 10 | 0.13 | 0.79 | 1.9 |
| New query with 1,000 matches, ms | At most 10 | 1.1 | 1.4 | 1.6 |
| New query with 1,000 matches among 10,000 candidates, ms | At most 10 | 2.5 | 3.8 | 6.2 |
| Saving 1,000 entries, ms | At most 100 | 41 | 45 | 46 |
| Compacting 30 days of one port, ms | At most 100 | 2.5 | 24 | 64 |
| Reading the history of a day, ms | At most 10 | 0.089 | 0.14 | 0.58 |
| Reading 60 days as 500 entries, ms | At most 100 | 1.7 | 3.6 | 3.8 |

## 2026-12-23, commit ff75558

Intel(R) Core(TM) i9-10900K CPU @ 3.70GHz, 96 GB of memory. Windows 11 Pro (10.0.26300), Bun 1.4.2.

| | Target | Median | 99% | Slowest |
| --- | --- | --- | --- | --- |
| New values, changes per second | At least 10,000 | 274,725 | 85,933 | **9,544** |
| New rooms and names, changes per second | At least 10,000 | 50,128 | 20,815 | **8,426** |
| From a change to the affected queries, ms | At most 10 | 0.019 | 0.058 | 7.2 |
| New query like those of a page, ms | At most 10 | 0.14 | 0.81 | 1.1 |
| New query with 1,000 matches, ms | At most 10 | 1.1 | 2 | 2.9 |
| New query with 1,000 matches among 10,000 candidates, ms | At most 10 | 2.9 | 5 | 6.6 |

## 2026-12-23, commit 1889c63

Intel(R) Core(TM) i9-10900K CPU @ 3.70GHz, 96 GB of memory. Windows 11 Pro (10.0.26300), Bun 1.4.2.

| | Target | Median | 99% | Slowest |
| --- | --- | --- | --- | --- |
| New values, changes per second | At least 10,000 | 285,307 | 149,589 | **9,127** |
| New rooms and names, changes per second | At least 10,000 | 50,548 | 17,035 | **8,550** |
| From a change to the affected queries, ms | At most 10 | 0.019 | 0.063 | 6.2 |
| New query like those of a page, ms | At most 10 | 0.97 | 7.3 | 8.9 |
| New query with 1,000 matches, ms | At most 10 | 6.1 | **12** | **15** |
| New query with 1,000 matches among 10,000 candidates, ms | At most 10 | **56** | **105** | **140** |

