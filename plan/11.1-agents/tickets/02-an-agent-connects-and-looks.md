# 02: An agent connects and looks

**What to build:** an administrator adds an agent in Admin and connects Claude Code with the line that is shown. The agent can then answer questions about the home.

**Blocked by:** 01

- [x] The MCP library is tried first, in Bun and with Claude Code, also on a version of MCP from 2025
- [x] An agent is added, gets its key once, and is approved in the same step
- [x] It has the same access after F1 has been restarted, and none after it has been disabled or withdrawn
- [x] It finds objects, and reads an object and its history
- [x] A wrong key, an address outside the home network, a request through a proxy and a page from another website are refused
- [x] Secrets are not in anything that an agent can read
- [x] The computer that runs F1 and another one on the network can both connect

**As built:** the library works in Bun with the versions of MCP from 2025-11-25 and 2026-07-28. Claude Code 2.1.358 uses the newest, and has answered questions about a made-up home. The computer that runs F1 can connect, also by its address on the network. The owner tries another computer, where the firewall of Windows can have to let port 4101 through.

`read_object` became `read_objects`, since most questions are about several. The [level](../../../docs/design/agents.md#access) is not shown yet, since all agents can only look until ticket 04. Admin got an SDK, `@f1/admin-sdk`, so that a plugin can have a part there without Admin knowing it.

**Another computer:** the owner has connected an agent on one computer to F1 on the server, 2026-12-28.
