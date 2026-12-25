# 04: Rings

**What to build:** Objects that are linked in a ring and never come to rest are stopped, so that they cannot keep F1 busy.

**Blocked by:** 02

- [x] A ring that carries more than 100 times in a second is stopped, and `error` of the link says why
- [x] A ring that comes to rest works
- [x] A link that is not in a ring can carry as often as it needs to
- [x] Announcing the link again starts it again
