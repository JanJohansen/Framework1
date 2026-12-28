# 07: The move

**What to build:** F1 on the server has everything from the computer of the owner, and is the one that the home uses.

**Blocked by:** 03, 04, 05

- [x] The guide gives the order: a backup of both parts, F1 at home is stopped, and only then are they put back on the server, since the flows run at once
- [x] Flows, dashboards, history, tags, agents and the settings of the plugins are there
- [ ] The browsers are approved at the new address, and the agents have the new address
- [ ] F1 at home no longer has the flows that the server runs

**Prepared 2026-12-28:** the steps are in the [guide](../../../docs/docker-guide.md#moving-f1-from-another-computer), and `bun run test:docker` moves a made-up home with its two backups. The owner does the move.

**Moved 2026-12-28:** the owner turned off the flows in F1 at home instead of stopping it, put the backup back on the server, and says that everything seems to work. The flows were then turned on there, and the history from before the move is there.

**Changed by the owner 2026-12-28:** F1 at home keeps its data folder, and the owner deletes the flows in it that the server runs. It was to start with an empty one. The owner also gives the agents the new address.
