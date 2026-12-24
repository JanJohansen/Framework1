# 08: Check and clean up

**Blocked by:** all others

- [x] The review that ends each part has been done, and what it found is corrected
- [x] It has been tried on the copy of the owner's home for a while, with the real server
- [x] The documents agree with what F1 does

**What was found:**

- **The real server** ran for some minutes on a copy of the saved data with the real home, which it only read. All 381 outputs were followed, a question about the busiest was answered in less than a millisecond, and after a sudden stop only the 19 seconds without F1 were unknown.
- **The review of the code** found ten mistakes, all corrected with a test. The worst were that values kept without contact were lost if F1 had been restarted meanwhile, that a port could get the history of another one after saving had failed, and that changes were dropped after the clock had been set back. Now, what cannot be saved is also tried again.
- **The review of our rules** found places where documents and code disagreed. The right of administrators to decide about history has got a [decision of its own](../../../docs/decisions/0011-administrators-decide-what-is-recorded.md) instead of a change to an old one.
