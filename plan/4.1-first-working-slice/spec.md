# Spec: first working slice, reading only

Approved by the project owner, 2026-12-23

This is step 4 of the [plan](../README.md). The design is approved and in the repo. This spec says **which part of it is built now** and how we know that it works. Where the spec only names a rule, the design document has the details:

[Architecture](../../docs/architecture.md) · [Core DB](../../docs/design/core-db.md) · [Protocol](../../docs/design/protocol.md) · [Framework SDK](../../docs/design/framework-sdk.md) · [Home Assistant plugin](../../docs/design/home-assistant.md) · [Glossary](../../GLOSSARY.md)

## Problem Statement

Framework1 exists only as documents and prototypes. Nobody can start it, see a real object in it, or build a plugin for it. Its central promise, that data moves only when someone needs it and only once per hop, has not been shown to hold in a complete system.

## Solution

One command starts Framework1. It starts the Home Assistant plugin in a process of its own, and everything in the home appears as live objects. A web page lists the lamps and shows at once when one is turned on, dimmed or loses contact. The slice only reads: it cannot switch anything.

**It is finished when** a test proves the [log example](../../docs/architecture.md#subscriptions-and-fan-out), without recording: two panels in one browser and one in another cause exactly one subscription at the owner, and none after all have closed. The owner of the project has also seen their own lamps on the page.

## User Stories

### A person at home

1. As a person at home, I want a page that lists all my lamps, so that I can see them in one place.
2. As a person at home, I want each lamp shown with the name it has in Home Assistant, so that I recognise it.
3. As a person at home, I want to see which room a lamp is in, so that I can tell similar lamps apart.
4. As a person at home, I want to see whether each lamp is on, so that I know what I have left on.
5. As a person at home, I want to see how bright a dimmable lamp is, so that I know more than on or off.
6. As a person at home, I want the page to change by itself when a lamp does, so that I never have to reload it.
7. As a person at home, I want a new lamp to appear and a removed one to disappear while the page is open, so that the list is always right.
8. As a person at home, I want to see when Home Assistant has no contact with a lamp, so that I do not trust an old value.
9. As a person at home, I want the last known values to stay visible, marked as possibly outdated, when the plugin is not running, so that the page is still useful.
10. As a person at home, I want a lamp whose state is not known to be shown as unknown and not as off, so that I am not misled.
11. As a person at home, I want the page to say when it has lost its connection and to recover by itself, so that I do not have to do anything after F1 has restarted.
12. As a person at home, I want to open the page on several devices at once, so that everyone in the home can use it.

### The administrator

13. As the administrator, I want to start all of F1 with one command, so that I do not have to know its parts.
14. As the administrator, I want a new browser to wait for approval and show a short code, so that nobody gets in unnoticed.
15. As the administrator, I want a command on the computer where F1 runs that prints an administrator code, so that I can approve the first browser.
16. As the administrator, I want that code to work once and to expire after 10 minutes, so that a code somebody finds later is worthless.
17. As the administrator, I want an approved browser to stay approved after a restart of F1, so that I approve it only once.
18. As the administrator, I want a client that uses an approved name with the wrong secret to be refused, so that a name cannot be stolen.
19. As the administrator, I want F1 to save only a hash of each secret, so that a stolen file gives nobody access.
20. As the administrator, I want to give the address and token of Home Assistant in `.env`, so that they are never in the repo.
21. As the administrator, I want the token never to appear in a log, an object or an error, so that it stays secret.
22. As the administrator, I want a crashed or hanging plugin to be restarted by itself, so that one fault does not need my attention.
23. As the administrator, I want the reason to be on the plugin's object when it is not working, so that I can find out what is wrong.

### Home Assistant

24. As the owner of a Home Assistant installation, I want every entity with a state to become an object, so that F1 knows my whole home and not only the lamps.
25. As the owner of a Home Assistant installation, I want every device to become an object, so that I can find what belongs together.
26. As the owner of a Home Assistant installation, I want sensors to have real numbers with units, choices and dates, so that other parts of F1 can use them.
27. As the owner of a Home Assistant installation, I want F1 to be unable to change anything in it, so that I can safely try this version.
28. As the owner of a Home Assistant installation, I want access tokens to be removed from the attributes, so that connected clients cannot see my cameras through them.
29. As the owner of a Home Assistant installation, I want changes to names, rooms and entities to reach F1 by themselves, so that I do not have to restart it.
30. As the owner of a Home Assistant installation, I want objects to survive its restart, so that they do not disappear and return each time.
31. As the owner of a Home Assistant installation, I want the plugin to connect again by itself, so that a network fault repairs itself.

### A plugin author

32. As a plugin author, I want to connect without giving address, name or secret, so that I can start with the actual plugin.
33. As a plugin author, I want to define a type once and get its ports and values checked in the editor, so that I notice mistakes while I write.
34. As a plugin author, I want ready-made shared types such as `light@1`, so that my lamps work together with those of others.
35. As a plugin author, I want to announce an object, change its outputs and remove it, so that others see what I provide.
36. As a plugin author, I want to give an object ports of its own, so that I do not need a type for every sensor.
37. As a plugin author, I want a clear error when two definitions of the same port differ, so that I can correct it.
38. As a plugin author, I want to always send events and leave it to the SDK to drop those that nobody needs, so that my code stays simple.
39. As a plugin author, I want to be told when the first subscriber comes and the last one leaves, so that I do costly work only when it is needed.
40. As a plugin author, I want my objects to be announced again after a lost connection, so that I do not have to handle it.
41. As a plugin author, I want to report on my plugin's own object what is wrong, so that the user can see it there.
42. As a plugin author, I want to subscribe to one object, one part of it, or everything that matches a query, so that I get exactly what I need.
43. As a plugin author, I want to subscribe to something that does not exist yet, so that the order in which things start does not matter.
44. As a plugin author, I want my Vue component to get reactive data and never to have to cancel anything, so that no subscription is forgotten.
45. As a plugin author, I want a scope of my own outside Vue, so that I can end many subscriptions at once.
46. As a plugin author, I want to test my plugin against a real hub inside `bun test`, so that a passing test means that it works in F1.

### A developer of F1

47. As a developer of F1, I want a test that proves the log example, so that I notice at once if fan-out breaks.
48. As a developer of F1, I want to ask the test hub who subscribes to an address, so that tests can check fan-out without looking inside.
49. As a developer of F1, I want identical queries to share one index object, so that many open pages cost no more than one.
50. As a developer of F1, I want a slow client never to delay others, and never to lose data without being told, so that the hub can be trusted.
51. As a developer of F1, I want a benchmark of the Core DB with saved results, so that I see when it becomes slower.
52. As a developer of F1, I want to run the tests of one package alone, so that I get an answer quickly.
53. As a developer of F1, I want the page to update while I edit it, so that I can work quickly on the UI.

## Implementation Decisions

### Modules

The folders, package names and rules for what may depend on what are in the [architecture document](../../docs/architecture.md#proposed-folders). These get content now:

| Module | Contains in this slice |
| --- | --- |
| Protocol | The messages, their form and the error codes. No dependency on the rest |
| Core DB | Objects, types, latest values, live queries and saving. No dependency on the hub |
| Core | The hub: connections, approval, routing and fan-out. Also starting and watching plugins |
| Framework SDK | Connecting, defining types, owning objects, subscribing and scopes, with a separate import for Vue. The shared types |
| Test hub | The real hub and Core DB in memory |
| Home Assistant plugin | Only a plugin server and types. No nodes and no UI |
| Server | Starts everything and serves the page. Holds the list of installed plugins, which for now is only Home Assistant |
| Web page | The waiting screen and the list of lamps |

### Protocol and hub

- Messages are JSON over WebSocket with full addresses, one at a time or several in an array. The slice uses `hello`, `waiting`, `welcome`, `get`, `subscribe`, `unsubscribe`, `set`, `patch`, `emit`, `reply`, `error`, `lost` and `close`.
- Unknown fields are ignored. The protocol version is agreed at the start, although only version 1 exists.
- Only the owner may announce an object or change its outputs. F1 owns types, clients and plugin objects. A connected plugin may also set the outputs of its own plugin object.
- The hub subscribes at the owner only for events and on-demand states, once for each address, and cancels as soon as the last subscriber has gone. If the owner connects again while somebody subscribes, the hub asks it again.
- A subscription to a whole object includes neither its events nor its on-demand values.
- Several connections can have the same name. The latest one that announced an object owns the objects, and the earlier one is closed with the reason `replaced`.
- When a client reads too slowly, the hub stops sending as soon as Bun reports that data is waiting. It keeps the latest value of each state and up to 1,000 events for each subscription, and reports dropped events with `lost`. A client that has read nothing for 30 seconds is disconnected.
- The hub pings every client every 10 seconds and disconnects it after 30 seconds without an answer.

### Approval

- Every client except an installed plugin must be approved. An installed plugin gets its address, name and secret from F1 when its process starts.
- Until the admin plugin exists, a browser is approved by entering the administrator code on its waiting screen. That also makes it an administrator, so **every browser approved in this slice becomes one**.
- Each client is a persistent object with the type `client@1`. Its calls `approve` and `withdraw` come with the admin plugin.
- The page must work over plain HTTP on the home network. Browsers then lack some functions, such as `crypto.subtle` and `crypto.randomUUID`, and the SDK must not depend on them.

### Core DB

- Its interface is asynchronous and exchanges only plain data, so that it can be moved to a process of its own later.
- Queries filter on ID, type with or without version, tag, owner, and online or offline. Each open query is an index object, and every query is registered under its rarest condition.
- Types are objects, sent by the SDK the first time an object uses them. An object is refused when two definitions of the same port differ.
- Every value has a timestamp. An older value never replaces a newer one, and a timestamp in the future is replaced by the time of the server.
- Objects are marked offline 2 seconds after their owner has gone. If they are not persistent, they are removed after five minutes offline.
- Persistent objects are saved with SQLite, which is built into Bun. In this slice they are clients, plugins and types. An approval is saved before the client is told about it.

### Framework SDK

- The interface is the one in the approved [design](../../docs/design/framework-sdk.md), without the parts listed under Out of Scope.
- Everything subscribed to belongs to a scope ([ADR 0006](../../docs/decisions/0006-scopes-end-subscriptions.md)). All scopes in a program share one connection, which counts who uses each address.
- What to send is decided when the running code has finished. Replacing one component with another that shows the same data therefore sends nothing.
- Only plain data and functions pass between the connection and a scope.

### Home Assistant plugin

- It depends only on the framework SDK, and follows the approved [design](../../docs/design/home-assistant.md) for objects, tags, types, value types, missing values and secrets.
- The part that sends commands has a fixed list of read commands and refuses everything else.
- Device objects and the tag `device-id` are made by one module that nothing else depends on, so that they are easy to remove.

### The page

- It subscribes to a query for `light@1` and to the outputs it shows. It uses only the framework SDK, and gets no special access.
- It shows name, room, on or off, brightness, error and offline. The look is simple, since styling is [investigated](../../docs/research/README.md) before step 5.

## Testing Decisions

**A good test** describes what a plugin author or a page can observe: which data arrives, what an owner is asked for, and which error is given. It does not look at how the hub or the Core DB stores anything, so it still passes after they have been rewritten.

**Nearly all tests use one seam: the framework SDK, connected to the test hub over a real WebSocket.** Protocol, hub, Core DB and SDK are then tested together, as an author uses them. They have no unit tests of their own.

| What | How it is tested |
| --- | --- |
| Fan-out, queries, scopes, reconnecting, offline objects, refused objects | Several SDK clients on one test hub |
| The log example | See below |
| Approval | The same, with a test hub where clients are not approved automatically |
| Approvals survive a restart | Two test hubs, one after the other, with the same saved data |
| A slow reader, and a plugin that crashes or hangs | A client in a process of its own, as in the prototype for [plugin processes](../../docs/research/plugin-processes-and-messages.md) |
| `useF1` | Small components in Vue's own renderer without a browser, as in the prototype for [subscriptions](../../docs/research/vue-subscriptions.md). This needs no extra test tool |
| Home Assistant plugin | A fake Home Assistant with made-up entities at one end, and an SDK client that reads the objects at the other |
| Types in the editor | The type check, with examples that must be refused |
| The page itself | By hand, by the project owner, against the real Home Assistant |

**The log example, step by step.** One client owns a script object with a `log` event. A panel is a scope.

| Step | Subscribed clients | Subscriptions at the owner |
| --- | --- | --- |
| Nobody has opened the log, and the owner sends an event | 0 | 0, and the event does not leave the owner |
| A panel opens in browser 1 | 1 | 1 |
| A second panel opens in browser 1 | 1 | 1 |
| A panel opens in browser 2 | 2 | 1 |
| The owner sends an event | 2 | 1, and each of the three panels gets it exactly once |
| Both panels in browser 1 close | 1 | 1 |
| The panel in browser 2 closes | 0 | 0 |

The owner is told to start once and to stop once during the whole test.

**The benchmark** is not a test that passes or fails. It uses the interface of the Core DB directly and measures the [performance targets](../../docs/design/core-db.md#performance) for objects, queries and values. The result is saved in the repo.

There is no earlier test code in the repo. The prototypes are the only examples, and are not to be copied into the product.

## Out of Scope

| Left out | Comes |
| --- | --- |
| Switching lamps: inputs, calls, call-outs and commands to Home Assistant | In a small spec of its own, right after this one |
| Configuration, the user's tags, and what is saved for a plugin in `welcome` | With the Explorer, step 5 |
| The Explorer, the admin plugin, withdrawing approvals, `describe`, and the lists of index objects and tag values | Step 5 |
| UI from plugins: templates, slots, compiling, and sharing the page's connection with other copies of the SDK | Step 5 |
| Manifests, and installing or updating plugins | Step 5 or later |
| Links and flows | Step 6 |
| History and recording, including keeping values and events while the connection is lost | Not planned yet |
| Streams | Not planned yet |
| Small devices: `maxMessage`, `wakesEvery` and `age` | With the first small device |
| Encryption, and finer permissions | Not planned yet |

After a lost connection, an owner announces its objects again with their latest values. Events from the time without a connection are lost until recording exists.

## Further Notes

**Choices made in this spec.** The design did not settle these. They are small enough to change when the ticket is built:

1. **Entering the administrator code.** The SDK design has `onWaiting: (code) => ...`, but no way to send the administrator code. The function gets a second argument, which the waiting screen calls with the code that was entered.
2. **Options for the test hub.** It can be started without automatic approval, with saved data from an earlier test hub, and with shorter times. The tests then do not have to wait 30 seconds for a client that hangs.
3. **Operations that are not built yet** are answered with the error `invalid` and a text that says so.
4. **The lamps are grouped by room and sorted by name**, and those without a room come last.

**Settled by the project owner on 2026-12-23:**

- **Dependencies:** `typescript`, `@types/bun`, `vue`, `vite`, `@vitejs/plugin-vue`, and `vue-tsc` to check the types in Vue files.
- **TypeScript 6 for now**, because `vue-tsc` does not work with TypeScript 7 yet.
- **Two start commands:** `bun start` for daily use, and `bun run dev` for development with Vite.

**Known numbers.** The real installation has 815 entities with a state, 35 lamps, 146 devices and about 5 changes per second.

## Tickets

| Ticket | Status |
| --- | --- |
| 01 [Two clients share an object](tickets/01-two-clients-share-an-object.md) | Done |
| 02 [The log example](tickets/02-the-log-example.md) | Done |
| 03 [Types and definitions](tickets/03-types-and-definitions.md) | Done |
| 04 [Live queries](tickets/04-live-queries.md) | Done |
| 05 [Lamps from Home Assistant](tickets/05-lamps-from-home-assistant.md) | Done |
| 06 [Lamps on a page](tickets/06-lamps-on-a-page.md) | Done |
| 07 [Approval](tickets/07-approval.md) | Done |
| 08 [Lost connections](tickets/08-lost-connections.md) | Done |
| 09 [Faulty plugins](tickets/09-faulty-plugins.md) | Done |
| 10 [Everything in Home Assistant](tickets/10-everything-in-home-assistant.md) | Done |
| 11 [Changes in Home Assistant](tickets/11-changes-in-home-assistant.md) | Done |
| 12 [Slow clients](tickets/12-slow-clients.md) | Done |
| 13 [Core DB benchmark](tickets/13-core-db-benchmark.md) | Done |
| 14 [Faster answers to new queries](tickets/14-faster-new-queries.md) | Done |
| 15 [What the review of the slice found](tickets/15-what-the-review-found.md) | Done |
