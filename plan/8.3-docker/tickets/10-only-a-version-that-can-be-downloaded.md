# 10: Only a version that can be downloaded

**What to build:** F1 tells about a new version only when the server can download it.

**Blocked by:** None

**What happened, 2026-12-31:** the page said that there was a new version, and "Restart with the new version" failed twice with `not found`, up to four minutes after GitHub had published it. For at least six minutes, the registry of GitHub gave different answers to the same question: a few in a hundred said that the image was not there. F1 told about it after one good answer about `latest`, and never asked for the name that the updater downloads.

**Decided by the owner, 2026-12-31:** F1 does not say that there is a new version when it is not ready to be downloaded.

- [x] Nothing is said about a version until everything that the updater downloads is there: the image by the ID of its commit, and all its parts
- [x] One good answer is not enough, since the next can be another. F1 asks several times, and again a minute later
- [x] A version that is not ready is no error on the page. The log says that F1 waits for it
- [x] The version that is told about is the one that the button starts, also when a newer one is on its way

**As built 2026-12-31:** F1 asks five times for each name, and all of it must be there in two looks in a row, a minute apart. Tried against GitHub about ten minutes after a version was published: some answers were still wrong, and F1 waited until they were right. The Compose file is the same as before. It is no guarantee, since the updater asks for itself a little later. If a download still fails, the button can be pressed again.

**To be seen on the server:** the version that has this is itself found in the old way. The next one after it is the first that F1 waits for.
