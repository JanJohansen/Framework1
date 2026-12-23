# Explorer design

Status: draft, 2026-12-23. The design is being discussed with the owner. What is under [Decided by the owner](#decided-by-the-owner) is agreed, and the rest is [still open](#still-open).

The Explorer is the plugin in which a developer or an administrator sees everything that exists in F1 and how it is connected. This document covers the first version, which only reads. It is [part 5.2 of the plan](plan.md#5-explorer-and-admin-plugin). Terms are defined in the [glossary](../GLOSSARY.md).

## Decided by the owner

Before this design: the Explorer is a plugin, it contains the [architecture view](architecture.md#seeing-the-running-architecture), its search is an [icon in the top bar](main-frame.md#decided-by-the-owner), and the selected object is a part of the web address.

2026-12-23:

### Finding an object

- **Filters and not a tree.** The left panel has owner, type and tags, such as room, each with a count. They are combined with each other and with a search field. A tree would force one order on objects that belong in several places.
- **One table** with name, ID, types and owner. It lists everything, also types, clients and plugins.
- **The table shows no values**, only what an object is and whether it is online. The page would otherwise subscribe to values from every object in the home.

### The selected object

- **It is shown in the right panel**, so that the table stays visible: name, ID, description, errors, types, tags and all ports, with live values, units and times.
- **Events and on-demand values do not start by themselves.** Each has a button, "Follow", and following stops when something else is selected.
- **Everything that leads to an object is a link:** a type, an owner, or the value of a tag that is the ID of an object. It works backwards too: a type lists its objects, a client what it owns, and a device its entities. The Explorer knows nothing about Home Assistant for this.

### The architecture view

- **It draws the running programs and not the objects:** F1 in the middle, with plugin servers, browsers and devices around it. Each shows how many objects it owns and how many subscriptions it has. The lines show the traffic right now.
- **When an object is selected**, only its path is drawn: the owner, F1, and every client that subscribes to it.
- **A browser tab is the smallest thing it can show.** The SDK in the page has already combined the subscriptions of its panels, so F1 never hears about each of them.

### Subscriptions and traffic

Each client object, such as `client/kitchen-tablet`, gets two on-demand outputs:

| Output | Holds |
| --- | --- |
| `_subscriptions` | The addresses that the client subscribes to |
| `_traffic` | Messages and bytes per second, in each direction |

- **They are for debugging, and are kept out of the way.** The underscore says so. How they are hidden is [still open](#still-open).
- **They are sent at most once a second**, and only while somebody looks.
- **They replace the earlier idea of a call that lists the subscriptions.** With a call, the page would have to keep asking. Making every subscription an object was rejected already, because watching them would create more of them. Here, watching costs at most two subscriptions for each client, so it cannot grow without end.

## What it needs that is not built

- `describe` in the [SDK](framework-sdk.md#what-an-object-has).
- On-demand outputs on the objects of F1 itself. The hub can only ask a connected client for them today.
- Counting messages and bytes in the hub.
- A way in the SDK to ask for all objects. The hub can do it already, since a query for `online` accepts both values.

## Still open

- What an underscore means in general, and where such outputs are hidden
- How the architecture view is drawn, and which programs are in it
- What the search looks in
- What is shown when the selected object is offline or disappears
- Whether the filters are remembered
