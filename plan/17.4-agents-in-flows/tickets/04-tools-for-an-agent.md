# 04: Tools for an agent

**What to build:** one chooses in the agent definition which tools of F1 an agent has, such as reading objects or controlling devices.

**Blocked by:** 01, and [17.3](../../17.3-roles/spec.md) 05 for protected objects

- [ ] The agent definition lists the tools that the installed plugins offer, grouped by plugin and level, and none is chosen from the start
- [ ] The common tools for finding, reading and controlling objects can be chosen too, without the MCP server being turned on
- [ ] An agent is only told about the tools that it has, and each use is checked again when it is carried out
- [ ] Protected objects are out of reach, as for external agents
- [ ] What an agent has done in the home is listed with the time
- [ ] An agent without tools for the home cannot change anything there, and it is tested
