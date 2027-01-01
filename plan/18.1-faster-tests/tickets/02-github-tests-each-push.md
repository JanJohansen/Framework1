# 02: GitHub tests each push

**What to build:** each push that changes the code runs the full suite on GitHub, and a version that fails is never published.

**Blocked by:** 01

- [x] The Docker image is only published when the full suite has passed for the same commit
- [x] Before each commit, and at the start of a session, the assistant looks up the last full run. One that failed is corrected first
- [x] `AGENTS.md` and [how we work](../../../docs/how-we-work.md) say so
