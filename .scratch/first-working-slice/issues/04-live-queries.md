# 04: Live queries

**What to build:** A client asks for "all lamps" and gets them now, and then every lamp that comes, changes or goes. It is one subscription, however many places in the program ask for the same.

**Blocked by:** 03

**Status:** ready-for-agent

**Design:** [queries and index objects](../../../docs/core-db.md#queries-and-index-objects), [performance](../../../docs/core-db.md#performance), [using the objects of others](../../../docs/framework-sdk.md#using-the-objects-of-others)

- [ ] A query can filter on ID, type, tag, owner, and online or offline. All conditions must be true, and each can list several values
- [ ] `lamp` finds every version of the type, and `lamp@1` only that one
- [ ] Each match has its ID, types, name, tags, owner and whether it is online
- [ ] An object that starts or stops matching appears or disappears for the subscriber, also when only a tag has changed
- [ ] With a list of parts, such as `outputs.on`, the subscriber gets them for every match, also for matches that come later
- [ ] With a type definition in the query, TypeScript knows the values
- [ ] Identical queries share one index object, whatever order the conditions are written in. It is gone when the last subscriber has left
- [ ] Other queries do not find index objects
- [ ] A value that contains a colon works in a query
- [ ] Each query is registered under its rarest condition, so that a change is checked only against the queries it can affect
