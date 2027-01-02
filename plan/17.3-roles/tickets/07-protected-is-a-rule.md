# 07: Protected is a rule

**What to build:** the tag `protected` works through ordinary rules, for AI agents and guests, and the code no longer knows the word.

**Blocked by:** 02

- [x] The roles Guest and Agent have the rule "tag `protected`: Read". Objects that have the tag today are still out of reach for agents
- [x] A role can follow links: using an object then also needs Use on everything that links lead to from it. The role Agent does
- [x] An agent can neither deploy a flow nor draw a draft that leads to an object that it may not use, whatever rule says so
- [x] A guest can press a button on a dashboard that starts a flow with a protected object
- [x] A card shows the values of a protected object without controls, and why
- [x] The [design for agents](../../../docs/design/mcp.md#what-is-protected), the page MCP in Admin and the glossary say so
