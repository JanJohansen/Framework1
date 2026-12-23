# Explorer design

Status: draft, 2026-12-23. The design is being discussed with the owner. What is under [Decided by the owner](#decided-by-the-owner) is agreed, and the rest is [still open](#still-open).

The Explorer is the plugin in which a developer or an administrator sees everything that exists in F1 and how it is connected. This document covers the first version, which only reads. It is [part 5.2 of the plan](plan.md#5-explorer-and-admin-plugin). Terms are defined in the [glossary](../GLOSSARY.md).

## Decided by the owner

Before this design: the Explorer is a plugin, it contains the [architecture view](architecture.md#seeing-the-running-architecture), its search is an [icon in the top bar](main-frame.md#decided-by-the-owner), and the selected object is a part of the web address.

2026-12-23:

### Finding an object

- **Filters and not a tree.** The left panel has owner, type and tags, such as room, each with a count. They are combined with each other and with a search field. A tree would force one order on objects that belong in several places.
- **One table** with name, ID, types and owner. It lists everything, also types, clients and plugins.
- **The search looks in name, ID, types, tags and owner.** Every word must be found somewhere, so "kitchen light" finds the lights in the kitchen, and matches in the name come first. It does not look in values or descriptions, because the page does not have them for every object. The icon in the top bar and the field above the table search in the same way.
- **The filters start empty each time the view is opened**, as in the lamps view. A forgotten filter would make it look as if objects were missing. The web address holds the selected object, and whether the architecture view is open.
- **The table shows no values**, only what an object is and whether it is online. The page would otherwise subscribe to values from every object in the home.

### The selected object

- **It is shown in the right panel**, so that the table stays visible: name, ID, description, errors, types, tags and all ports, with live values, units and times.
- **Events and on-demand values do not start by themselves.** Each has a button, "Follow", and following stops when something else is selected.
- **An object that goes offline** keeps its last values, dimmed and marked as possibly outdated. When it disappears, the panel says that it does not exist right now, and is filled in again by itself if the object returns. A link to an object that is missing works the same way.
- **[Debug ports](architecture.md#debug-ports)** are in a section called "Debug", which is closed until the user opens it.
- **Everything that leads to an object is a link:** a type, an owner, or the value of a tag that is the ID of an object. It works backwards too: a type lists its objects, a client what it owns, and a device its entities. The Explorer knows nothing about Home Assistant for this.

### The architecture view

- **It draws the running programs and not the objects:** F1 in the middle, with plugin servers, browsers and devices around it. Each shows how many objects it owns and how many subscriptions it has. The lines show the traffic right now.
- **It draws every connected client**, and each installed plugin whose process should be running but is not, clearly marked. A switch shows the clients that are not connected too.
- **A plugin with only UI is not drawn.** It runs inside the browsers, and F1 does not know which of them use it. It is in the table.
- **When an object is selected**, only its path is drawn: the owner, F1, and every client that subscribes to it.
- **The lines of a path say what is sent**, such as `on` and `brightness`. The line from the owner shows whether a value is always sent, or only because somebody subscribes right now. The owner agreed to this for now, and wants to see how it works in use.
- **We draw it ourselves**, in SVG and without a graph library.
- **A browser tab is the smallest thing it can show.** The SDK in the page has already combined the subscriptions of its panels, so F1 never hears about each of them.

### Subscriptions and traffic

Each client object, such as `client/kitchen-tablet`, gets two on-demand outputs:

| Output | Holds |
| --- | --- |
| `_subscriptions` | The addresses that the client subscribes to |
| `_traffic` | Messages and bytes per second, in each direction |

- **They are [debug ports](architecture.md#debug-ports)**, which the underscore says. The architecture view uses them without showing their names.
- **They are sent at most once a second**, and only while somebody looks.
- **They replace the earlier idea of a call that lists the subscriptions.** With a call, the page would have to keep asking. Making every subscription an object was rejected already, because watching them would create more of them. Here, watching costs at most two subscriptions for each client, so it cannot grow without end.

## What it needs that is not built

- `describe` in the [SDK](framework-sdk.md#what-an-object-has).
- On-demand outputs on the objects of F1 itself. The hub can only ask a connected client for them today.
- Counting messages and bytes in the hub.
- A way in the SDK to ask for all objects. The hub can do it already, since a query for `online` accepts both values.

## Still open

- How the architecture view looks. A prototype with three versions, on the branch `prototype/explorer`, is to answer this.
