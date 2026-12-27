# 02: An agent connects and looks

**What to build:** an administrator adds an agent in Admin and connects Claude Code with the line that is shown. The agent can then answer questions about the home.

**Blocked by:** 01

- [ ] The MCP library is tried first, in Bun and with Claude Code, also on a version of MCP from 2025
- [ ] An agent is added, gets its key once, and is approved in the same step
- [ ] It has the same access after F1 has been restarted, and none after it has been disabled or withdrawn
- [ ] It finds objects, and reads an object and its history
- [ ] A wrong key, an address outside the home network, a request through a proxy and a page from another website are refused
- [ ] Secrets are not in anything that an agent can read
- [ ] The computer that runs F1 and another one on the network can both connect
