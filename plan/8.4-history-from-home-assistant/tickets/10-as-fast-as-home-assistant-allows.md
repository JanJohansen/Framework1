# 10: As fast as Home Assistant allows

**What to build:** fetching earlier history takes no longer than it has to, without holding up Home Assistant. Feedback from the owner, 2026-12-26, after "Fetch again" seemed to stand still.

**Blocked by:** None

Found: there is a pause of 0.1 seconds before each question, however small. The history of the owner has 4,800 gaps, and each is a question of its own.

- [x] The pause follows from how long Home Assistant took to answer, so small questions come quickly and large ones leave room for others
- [x] The page never says "0 of" a number that goes down. It did when the page was newer than the server, which did not tell how many were done
- [x] Measured on the real home: how long it takes, and how long others wait meanwhile
