# 04: Agents reach F1 on the server

**What to build:** an agent on the computer of the owner uses F1 on the server.

**Blocked by:** 03

- [x] It connects with the name and port 4101
- [ ] The links to pages that it gets begin with `https://`, and work
- [ ] The plugin sees the real address of the sender, tried on the server. If Docker hides it, one of the ways in the design is used
- [x] An address outside the home network is still refused

**As built:** the links begin with `https://` when there is a proxy and the agent uses a name in `F1_NAMES`, and tests cover that. The rest is tried on the server.

**Tried by the owner 2026-12-28:** an agent on the computer of the owner is connected to F1 on the server. The links and the address of the sender have not been looked at.

**After the move 2026-12-28:** the agent of the owner is refused, since the server answers 401 to its key. It was probably added on the server before the move, which replaced the agents there. The owner adds it again.
