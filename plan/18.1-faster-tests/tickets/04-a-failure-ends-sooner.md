# 04: A failure ends sooner

**What to build:** a browser test that fails does not let the ones after it wait for their limits too.

**Blocked by:** None

- [x] A browser part ends when one of its tests has run into the limit of 120 s, and says that the rest was not run
- [x] The limit itself stays, since a slow computer must not make a test fail

**As built:** the part goes on, and every later wait in it fails at once and says why. Tests that wait for nothing still show their result.
