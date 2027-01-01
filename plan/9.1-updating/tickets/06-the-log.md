# 06: The log of F1

**What to build:** Admin shows what F1 and its plugins write to stdout and stderr, also during an update. The owner asked for it 2027-01-01, and wants it as an output of the object that represents F1.

**Blocked by:** None

**Decided by the owner, 2027-01-01:** there is one log for everything, on `f1/app`, and no object or output of its own for the updater. Every approved client can read it for now, until there is a [generic access control](../../README.md#later). Whoever writes to stdout keeps secrets out of it, and F1 hides nothing afterwards. In Docker, the server runs under the supervisor too.

- [x] `f1/app` has the stream output `log`, with the latest 2000 lines and then each new one: the time, the source, which is F1, the update or a plugin, and whether it is stderr
- [x] The lines are also in a file in the data folder, so that those of an update, of a start that failed and of the run before are there when F1 is back
- [x] The administrator code is never in it, since whoever reads it could become an administrator
- [x] Admin has the tab Log, with its own address, and filters for the source and for stderr. The card about a new version leads to it
- [x] Everything is still written in the window of F1, and in the log of Docker
