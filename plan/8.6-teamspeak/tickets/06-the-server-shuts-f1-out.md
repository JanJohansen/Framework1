# 06: The server shuts F1 out

**What to build:** when the TeamSpeak server refuses F1 because of too many commands, F1 waits for as long as the server says before it connects again.

**Blocked by:** 03

Found by the owner in the log of Home 1, 2027-01-01, right after a start: "client is flooding" one second after the start, and a lost connection three seconds later. F1 had connected again after one second, and did not read the time to wait that the server can give in `extra_msg`.

- [x] After "client is flooding", F1 sends nothing until the time that the server gives has passed
- [x] The same when the server refuses the connection because the address is banned
- [x] When the server gives no time, F1 waits a minute
- [x] The output `error` of the plugin has the time that the server gives

**As built:** tested with a made-up server only. The cause of the refusal itself is not known. The owner had restarted two instances of Home 1 at the same time, on two computers with different IP addresses. Each sends at most three commands a second. That is the cause only if the server counts both together, such as by login, or sees both from one address. F1 can therefore be shut out again, and then it waits.
