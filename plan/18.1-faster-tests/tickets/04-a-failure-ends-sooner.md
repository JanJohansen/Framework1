# 04: A failure ends sooner

**What to build:** a browser test that fails does not let the ones after it wait for their limits too.

**Blocked by:** None

- [ ] A browser part ends when one of its tests has run into the limit of 120 s, and says that the rest was not run
- [ ] The limit itself stays, since a slow computer must not make a test fail
