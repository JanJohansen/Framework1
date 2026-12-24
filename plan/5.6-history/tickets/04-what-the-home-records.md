# 04: What the home records

**What to build:** The Home Assistant plugin suggests how the outputs of its devices are recorded, so that the owner's home is recorded from the start.

**Blocked by:** 02

- [x] Numbers, true and false, choices and events are recorded
- [x] What is for finding faults is not, except batteries. Settings are not either
- [x] The main entity of a device is recorded too, by the shared types
- [x] It has been tried on the copy of the owner's home, and the number of ports and entries a day is known

**As built:** 381 of the 916 outputs of the owner's home are recorded, with about 480,000 entries and 11 MB a day. 94 % of the entries come from 20 readings of Shelly devices, which change every few seconds. The storage was therefore also measured with [a port that changes every two seconds](../../../docs/research/core-db-performance.md#a-port-that-changes-every-two-seconds).
