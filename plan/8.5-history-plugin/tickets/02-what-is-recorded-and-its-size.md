# 02: What is recorded, and its size

**What to build:** F1 can tell everything that is recorded, with the policy of each output, how much room it takes, and how much it is expected to take in the end.

**Blocked by:** None

- [x] `f1/history` has the debug output `_recorded`, which is computed only while somebody follows it
- [x] An output that is no longer recorded, or whose object is gone, is there as long as there is history of it
- [x] The size is close to what the file takes, and measuring it does not hold up saving
- [x] Nothing is expected of an output before it has been recorded for an hour
