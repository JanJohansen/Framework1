# 04: Live queries

**What to build:** A client asks for "all lamps" and gets them now, and then every lamp that comes, changes or goes. It is one subscription, however many places in the program ask for the same.

**Blocked by:** 03

**Design:** [queries and index objects](../../../docs/design/core-db.md#queries-and-index-objects), [performance](../../../docs/design/core-db.md#performance), [using the objects of others](../../../docs/design/framework-sdk.md#using-the-objects-of-others)

- [x] A query can filter on ID, type, tag, owner, and online or offline. All conditions must be true, and each can list several values
- [x] `lamp` finds every version of the type, and `lamp@1` only that one
- [x] Each match has its ID, types, name, tags, owner and whether it is online
- [x] An object that starts or stops matching appears or disappears for the subscriber, also when only a tag has changed
- [x] With a list of parts, such as `outputs.on`, the subscriber gets them for every match, also for matches that come later
- [x] With a type definition in the query, TypeScript knows the values
- [x] Identical queries share one index object, whatever order the conditions are written in. It is gone when the last subscriber has left
- [x] Other queries do not find index objects
- [x] A value that contains a colon works in a query
- [x] Each query is registered under its rarest condition, so that a change is checked only against the queries it can affect

## Comments

Built 2026-12-23. The tests are `queries.test.ts` in `packages/test-hub/test`.

Settled while building, and recorded in the design documents:

- One query has exactly one name. The SDK writes it, and the hub refuses another order with an error that gives the right one.
- A match is shown when all its parts have arrived.
- `data` of a query is empty, and not `undefined`, until the first answer.

The last point in the list, registering a query under its rarest condition, cannot be seen from outside. It was measured once with 100,000 objects and 1,000 open queries that all included a type that every object had: 25 µs for a change to a tag, 5 µs for a change to a value, and 0.6 ms to answer a new query. Ticket 13 makes this a benchmark.

To know in later tickets:

- **08:** when a client connects again, its queries give all matches anew. Those that have gone in the meantime must disappear from `data`.
- **08:** the index already knows `online`, but nothing sets it to `false` yet.
- **12:** a program that subscribes to parts sends one message for each part of each match. They could be sent in one array if there are many.
