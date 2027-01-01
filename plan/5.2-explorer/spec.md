# Spec: the Explorer

Approved by the project owner, 2026-12-23. The panel of the selected object has changed since, see the [design](../../docs/design/explorer.md#the-selected-object)

This is the second of the four parts of step 5 in the [plan](../README.md#steps-and-parts). A developer or an administrator can find everything that exists in Framework1, look at it, and see how it is connected. This part only reads. The [design](../../docs/design/explorer.md) is approved. This spec says what is built, and settles what the design left open. The choices that were new to the owner are [listed at the end](#choices-made-in-this-spec).

[Explorer design](../../docs/design/explorer.md) · [Seeing the running architecture](../../docs/architecture.md#seeing-the-running-architecture) · [Debug ports](../../docs/architecture.md#debug-ports) · [Protocol](../../docs/design/protocol.md#subscriptions) · [Framework SDK](../../docs/design/framework-sdk.md#using-the-objects-of-others) · [Main frame](../../docs/design/main-frame.md) · [Glossary](../../GLOSSARY.md)

The prototype is on the branch `prototype/explorer`, in `plugins/explorer`. **Objects (O), Programs (C) and Architecture (D) are the ones to build.** A and B were not chosen. Its code is not to be copied: its data is made up, and it has no tests of its own functions.

## Problem Statement

A home has about a thousand objects, and the page shows only the lamps among them. Whoever wants to know what a sensor reports, what it is called or who owns it has no place to look. Nobody can see which programs are running, how busy they are, or who uses what. When something does not work, a developer has to guess whether a value was never sent, never asked for, or lost on the way.

## Solution

A plugin called the Explorer, with three parts:

- **Objects** lists everything, with filters and a search. The selected object is shown beside the list with all its ports and live values.
- **Programs** shows every plugin server, browser and device, and how busy each one is.
- **Architecture** draws who uses whose objects, in both directions, and can be opened to see what is inside a program.

A search in the top bar finds an object from any view.

**It is finished when** tests prove that:

- everything in a home of 1,000 objects can be found with the filters and the search, and the selected object shows live values
- opening an object starts no event and no on-demand value until the user follows it, and following ends when something else is selected
- the subscriptions, traffic and requests that F1 shows for a client are those it really has, and F1 measures traffic only while somebody looks
- the lines in Architecture are exactly those that follow from the subscriptions and requests, and none runs behind a program

The owner has also found an object of their own home, and seen in Architecture which programs use it.

## User Stories

### Someone who looks for an object

1. As a developer, I want one table with everything that exists, so that I do not need to know where something belongs.
2. As a developer, I want to filter by owner, type and tags such as room, so that I can narrow a thousand objects down to a few.
3. As a developer, I want to combine filters with each other and with the search, so that I can ask for the thermometers in the kitchen.
4. As a developer, I want to choose several values in one group, so that I can see the kitchen and the hall together.
5. As a developer, I want a count beside each filter, so that I know what I will get before I choose it.
6. As a developer, I want to search with several words in any order, so that "kitchen light" finds the lights in the kitchen.
7. As a developer, I want matches in the name first, so that what I meant is at the top.
8. As a developer, I want the type and owner beside the name, so that I can tell a lamp from its device with the same name.
9. As a developer, I want to see which objects are offline, so that I know which values can be outdated.
10. As a developer, I want the filters to be empty when I open the view, so that a forgotten one does not hide anything.
11. As a developer, I want types, clients and plugins in the same table, so that I can look at them in the same way.
12. As a user of any view, I want a search in the top bar, so that I can find an object without leaving first.
13. As a user of a phone, I want to read the names in the table, so that it is useful there too.

### Someone who looks at an object

14. As a developer, I want to see the name, ID, description, types and tags of an object, so that I know what it is.
15. As a developer, I want to see all its ports with live values, units and times, so that I know what it does now.
16. As a developer, I want to see the errors of an object, so that I know why it does not work.
17. As a developer, I want to see ports that are described but not there right now, so that I know what the object can have.
18. As a developer, I want to start an event or an on-demand value myself, so that looking at an object does not disturb it.
19. As a developer, I want that to stop when I select something else, so that I cannot forget it.
20. As a developer, I want the last values of an offline object to be dimmed and marked, so that I do not take them for new ones.
21. As a developer, I want the panel to say that an object does not exist right now, and to fill in again when it returns, so that I can wait for it.
22. As a developer, I want to follow a link to the type, the owner or the device of an object, so that I can find my way around.
23. As a developer, I want the opposite as well, from a device to its entities, from a type to its objects and from a client to what it owns, so that I can go both ways.
24. As a developer, I want to see who uses an object, so that I know what a change affects.
25. As a developer, I want debug ports in a closed section, so that they are there when I need them and otherwise out of the way.
26. As a developer, I want a link to a selected object, so that I can bookmark it or send it to someone.

### Someone who wants to know what is running

27. As the administrator, I want a card for each plugin server, browser and device, so that I see what is running.
28. As the administrator, I want to see how much traffic each one has right now, so that I can find the one that is too busy.
29. As the administrator, I want to see how many objects and subscriptions each one has, so that I understand why it is busy.
30. As the administrator, I want a plugin that should be running but is not to be clearly marked, so that I notice it.
31. As the administrator, I want to show the clients that are not connected, so that I can find a device that is missing.
32. As the administrator, I want to go from a program to the list of what it owns, so that I can look further.

### Someone who wants to know how it is connected

33. As a developer, I want a line from each owner to whoever uses its objects, so that I see how the programs depend on each other.
34. As a developer, I want to see what a program asks others for as well as what it gets, so that I see both directions.
35. As a developer, I want to see what was asked for a moment before I opened the view, so that I do not have to be there when it happens.
36. As a developer, I want every program to be closed at first, so that a large home still fits.
37. As a developer, I want to open a program and see what is inside, so that I can follow one device.
38. As a developer, I want to select something inside a program, such as a lamp, and see its lines light up, so that I see exactly who uses it.
39. As a developer, I want to select an object and see only its path, so that nothing else distracts me.
40. As a developer, I want the path to say what is sent, and whether it is always sent or only because somebody subscribes, so that I understand the traffic.
41. As a developer, I want to select a line and see the objects behind it, so that a number becomes something I can look at.
42. As a developer, I want programs that nobody uses and that use nothing to be listed apart, so that they do not disturb the drawing.
43. As a developer, I want to leave out F1's own objects and be able to show them, so that the drawing is about the home first.
44. As someone who is disturbed by movement, I want the dots to be still, so that I can use the view.
45. As someone without a mouse, I want to use everything with a keyboard, so that the drawing is not closed to me.

### A plugin author

46. As a plugin author, I want to do nothing for my plugin to appear, so that every plugin can be examined in the same way.
47. As a plugin author, I want to have debug ports of my own, so that I can see what goes on in my plugin.
48. As a plugin author, I want one function that tells what an object has, so that I do not have to look up its types myself.
49. As a plugin author, I want to subscribe to all objects, so that I can make a tool like the Explorer.

### A developer of F1

50. As a developer of F1, I want the Explorer to use nothing but the framework SDK, so that it proves that a plugin needs no special access.
51. As a developer of F1, I want traffic to be measured only while somebody looks, so that it costs nothing otherwise.
52. As a developer of F1, I want what F1 remembers about requests to have a limit, so that a client cannot fill the memory.

## Implementation Decisions

### What F1 tells about its clients

F1 makes all of this, on the client objects that it owns. The author of a plugin does nothing, and a plugin cannot change it.

- **`client@1` gets three on-demand outputs**, as in the [design](../../docs/design/explorer.md#subscriptions-and-traffic). They are debug ports, and are described in the type like any other output:

| Output | Holds |
| --- | --- |
| `_subscriptions` | A list of the addresses that the client subscribes to, queries included |
| `_traffic` | Messages and bytes per second, from the client and to it |
| `_requests` | A list of the inputs and calls that the client has used, each with its address and when it last did. Not the values |

- **The hub answers for F1's own on-demand outputs.** Today it can only ask a connected client. The rules are the same as for any owner: it starts with the first subscriber, stops with the last, and the value is not saved.
- **At most one change each second** for each output, and none when nothing has changed.
- **All connections of a client count together**, since all tabs of a browser are one client.
- **Traffic is counted as the messages are written**, so a client that reads slowly shows what it was really sent. Bytes are the length of the text of the messages, without what the network adds. Nothing is counted while nobody looks, and the first number therefore comes after a second.
- **Requests are noted all the time.** An address is noted when F1 has accepted the request, also if the owner then fails. A request that F1 refuses, because the object does not exist or its owner is offline, is not. F1 keeps the 1,000 addresses that a client has used most recently, and forgets them all when its last connection ends.
- **A client that is not connected** has no subscriptions, no traffic and no requests.
- **`client@1` also gets the output `kind`:** `plugin`, `browser` or `device`. The hub knows it from the connection: installed plugins are known, a browser always says which page it comes from, and everything else is a device. It is saved with the object. It is only for showing, and gives no access.
- **`plugin@1` gets the output `server`**, which says whether the plugin has a plugin server. Without it, nobody could tell a plugin that has stopped from one that has only UI.

### The framework SDK

- **`describe`** gives the outputs, inputs, calls, call-outs and configuration of an object, put together from its types and its own definition, as [designed](../../docs/design/framework-sdk.md#what-an-object-has). It fails with `not-found` for an object that does not exist. A type that is missing is left out, since the rest is still useful. For the object of a type, it describes the type object itself, which has no ports.
- **A query for `online` accepts both values**, like the other conditions. That finds every object, and the hub can do it already.
- The Explorer needs nothing else from the SDK.

### The Explorer plugin

- **A new plugin with only UI:** a navigation entry, a view and a tool. It depends only on the framework SDK, and can be disabled.
- **It is at the bottom of the navigation, next to Admin.** The entries are sorted by title, and a new browser opens the first one. That would otherwise be the Explorer and not the lamps.
- **The three parts are chosen in the toolbar.** The web address holds the part and what is selected, which can be an object or a line. The back button therefore works. What is selected stays selected when the part is changed.
- **An address with only the ID of an object** is opened in Objects.
- **The filters, the search, the switches and which programs are open** are not in the address, and start again each time the view is opened.
- **The list of all objects is subscribed to while the view or the search in the top bar is open**, and not before.

### Objects

- **The table** has one line for each object: name, ID, types and owner, and a mark if it is offline. It shows no other values. When there is little room, the ID disappears first. On a phone only name and owner are left, and a long name takes several lines there.
- **An object without a name** shows its ID instead. An owner is shown with the title of the plugin if there is one, and otherwise with its name.
- **The left panel** has a group for the owner, one for the type, and one for each tag. Values in a group are alternatives, and all groups must fit. The number beside a value is how many objects there would be with it, given the other groups and the search. Values that give nothing are hidden, except those already chosen.
- **Every tag that has few values** gets a group. One with a different value for nearly every object, such as the ID of a device, gets none, because it would be as long as the table. The Explorer decides this from the tags that exist and knows no names of tags.
- **The search** looks in name, ID, types, tags and owner, without regard to capital letters. Every word must be found somewhere. Matches in the name come first, and the rest is in alphabetical order.
- **The footer** says how many objects are shown and how many there are.
- **The search in the top bar** uses the same function and shows the first 20. Choosing one opens it in Objects.
- **It stays quick with 3,000 objects:** what is typed is shown at once, and the table within a tenth of a second.

### The selected object

- **The right panel** shows name, ID, description, errors, types, tags, outputs, inputs, calls and debug ports. What the types and the definition describe but the object does not have right now is shown dimmed.
- **Values are shown with their unit and time.** A value that is too long is shortened, and can be opened.
- **"Follow"** starts an event or an on-demand value. For an event, the panel lists the latest 100 with their times, and says if some were lost. It ends when something else is selected, when the view is closed, and when the user stops it.
- **Offline:** the values are dimmed, and a line says that they may be outdated.
- **Missing:** the panel says that the object does not exist right now, and is filled in by itself if it appears.
- **Links:** a type, an owner, and each tag value that is the ID of an object. In the opposite direction: a type lists its objects, a client what it owns, and any object those that have its ID in a tag. A long list shows the first ones and a button that shows them all in the table.
- **"Used by"** lists the clients that subscribe to the object, and those that have asked it for something, with the ports in question. The browser that the user sits at is marked "This browser", because the panel itself subscribes to the object.
- **"Show in Architecture"** changes the part and keeps the object.
- **Debug** is a section that is closed at first, and is there only if the object has debug ports. They are followed like other on-demand values.
- **Nothing can be changed.** Inputs and calls are shown without controls.

### Who uses what

One set of plain functions works this out from the objects and the three outputs of the clients. Programs, Architecture and "Used by" all use it.

- **A program uses an object** if it subscribes to it or a part of it. **It asks for something** if it has used one of its inputs or calls.
- **A query counts as use of F1's own objects** and not of every object that it finds. The Explorer itself has a query for everything, and would otherwise use everything.
- **A line is one owner and one user**, and its thickness follows from the number of objects.
- **What is inside a program** is found by tags that hold the ID of another object with the same owner: an outlet with the tag `part-of` is inside its power strip. An object whose tags lead nowhere stands alone. If this leads in a circle, each object in the circle stands alone.
- **The user's side of a line ends at the program**, since F1 knows only which client subscribes. That changes with links in step 6.

### Programs

- **F1 is a bar at the top**, and below it are cards in three groups: plugins, browsers and devices. A card shows how many objects the program owns, how many subscriptions it has, its messages and bytes per second, and a graph of the last 40 seconds. The graph begins when the view is opened.
- **Every connected client that has been approved** has a card. Those that wait for approval are under Admin.
- **An installed plugin whose process should run but does not** has a card that says so, with its error. A disabled plugin is shown with those that are not connected. A plugin with only UI has no card.
- **A switch shows those that are not connected.** Architecture has the same one.
- **A selected program** is shown in the right panel, with its subscriptions and requests, and a button that shows what it owns in Objects.

### Architecture

- **Programs that only own are on the left, those that only use are on the right, and those that do both are in the middle.** F1 is not drawn. Programs without any line are listed apart.
- **Blue lines go from the owner to whoever gets its values. Green lines go from whoever asks to the owner**, and light up when something has just been asked for. A checkbox hides the green ones.
- **A line never runs behind a program.** One that has to pass the middle gets a place of its own above it.
- **Programs are closed at first.** An open one lists what is inside that somebody uses now, and says how many others there are. Two buttons show what is inside all of them, and close them.
- **Selecting something inside a program** lights up its lines: to the program that uses it, or to the part if both are known. The right panel shows the object.
- **Selecting a line** shows the objects behind it, with their ports.
- **With an object selected**, only its path is lit, with the ports written on the lines. The right panel says whether a value is always sent, or only because somebody subscribes. If nobody uses the object, it says so.
- **"Show F1 itself"** adds F1 as an owner, with clients, plugins, types and queries.
- **Dots move along the lines**, and are still if the device asks for less motion.
- **It is drawn in SVG by ourselves**, without a graph library. The layout is a plain function from the programs and lines to positions.
- **Programs, lines and what is inside can be reached and selected with the keyboard**, and have a name that a screen reader can say.
- **On a phone** it is scrolled sideways, and the panel covers it.
- **There is no left panel** in Programs and Architecture.

## Testing Decisions

**A good test** describes what a client, a plugin author or a user can observe, as before.

| What | How it is tested |
| --- | --- |
| `_subscriptions`, `_traffic`, `_requests` and `kind`: right numbers, at most one change each second, several connections, nothing while nobody looks, what is forgotten | SDK clients on one test hub, with short times as in the tests of lost connections. `Origin` is set as a browser does |
| A plugin cannot change them, and a restart of F1 | The same, with saved data |
| `server` on a plugin with and without a plugin server | The server, with small test plugins |
| `describe`, and a query for all objects | SDK clients on one test hub, and the type check |
| Filters with counts, the search, which tags get a group, what is inside what, who uses what, the layout | Plain functions of the Explorer plugin, like those of the lamps and the admin plugin |
| No line runs behind a program | The layout function, with many made-up homes |
| The view, the links, "Follow", the address, the search in the top bar, the keyboard, a narrow screen | New parts of the browser test |
| The look, and a phone | By hand, by the project owner |

**No new seam is needed.** All four exist: clients on a test hub, the server with test plugins, the plain functions of a plugin, and the finished page in Edge. The browser test gets a larger home, with about 1,000 objects and several clients that use and ask for each other's objects. Its parts still run at the same time, and must still finish in less than a minute.

**The complete example.** A plugin H owns a lamp. A browser B shows it, and a device D switches it. A second browser E has the Explorer open:

| Step | What E sees |
| --- | --- |
| B subscribes to `on` of the lamp | A blue line from H to B. "Used by" of the lamp names B, with `on` |
| D sets the input `on` | A green line from D to H that lights up |
| E is closed and opened again | Both lines, since D's request is remembered |
| E selects the lamp | The path of the lamp, and E itself as "This browser" |
| B closes its page | The blue line to B is gone. The lamp has not noticed anything |
| D disconnects and connects again | D is there without a line, since its requests are forgotten |
| H stops | H is marked as not running. The lamp is offline, with its last values |

## Out of Scope

| Left out | Comes |
| --- | --- |
| Changing anything: configuration, tags, inputs and calls | Part 3 |
| Object UI from plugins, and the Explorer SDK | Part 4 |
| Debug ports in the property editor | Part 3, by the same rule |
| Which script or flow uses an object | Step 6, with links |
| Saved data whose object is gone, and cleaning up | When something can be configured, in part 3 or later |
| Lists of what exists, `IDX/?` and `IDX/type=?` | When a client needs them. The Explorer has all objects already |
| Which plugins run in the [fallback](../../docs/architecture.md#developing-and-deploying-plugins-separately) | With plugins from outside |
| Traffic for each owner or each line | If the owner misses it |
| History, and graphs of values | With recording |
| Searching in values and descriptions | If the owner misses it |

## Further Notes

### Choices made in this spec

These were new to the owner, who approved them with the spec:

1. **F1 says what kind of client each one is**, and whether a plugin has a plugin server. The design groups the cards by it, but F1 does not tell today.
2. **The Explorer is at the bottom of the navigation, next to Admin.** A new browser would otherwise open it first, since it comes before Lamps in the alphabet.
3. **The browser that the user sits at appears as a user of the selected object**, marked "This browser". The panel really does subscribe, and hiding it could also hide that another view on the same page uses the object.
4. **A query does not count as using what it finds.**
5. **F1 remembers the 1,000 latest addresses** that each client has asked for, and forgets them when the client disconnects.
6. **Clients that wait for approval are not in Programs or Architecture.**
7. **Tags with a different value for nearly every object get no filter.**
8. **Following an event shows the latest 100**, and the search in the top bar the first 20.

### Where the rules are

The new rules are in the design documents since the approval: what F1 tells about a client in the [protocol](../../docs/design/protocol.md#what-f1-tells-about-a-client), `server` in the [architecture document](../../docs/architecture.md#disabling-a-plugin), `describe` and a query for everything in the [framework SDK](../../docs/design/framework-sdk.md#what-an-object-has), and the place in the navigation in the [main frame](../../docs/design/main-frame.md#decided-by-the-owner).

### Good to know

- **Architecture will be nearly empty at first.** Home Assistant is the only plugin with a plugin server today, so it will show that and the browsers. It becomes useful with step 6.
- **Every approved client can see what the others use and ask for**, such as which browser last switched a lamp. That follows from the decision that debug ports are not secret. Finer permissions come later.

### Uncertain

- **The first load of 1,000 objects** has not been measured from F1 to a phone. The answer is only the basic information of each object, but should be measured with the first ticket that needs it.
- **How well the drawing works with many programs.** The prototype had 24. A real home will not have as many for a long time.

## Tickets

| Ticket | Status |
| --- | --- |
| 01 [Everything in one table](tickets/01-everything-in-one-table.md) | Done |
| 02 [Filters and search](tickets/02-filters-and-search.md) | Done |
| 03 [The selected object](tickets/03-the-selected-object.md) | Done |
| 04 [Following events and on-demand values](tickets/04-following.md) | Done |
| 05 [Links between objects](tickets/05-links-between-objects.md) | Done |
| 06 [Search from every view](tickets/06-search-from-every-view.md) | Done |
| 07 [Who uses an object](tickets/07-who-uses-an-object.md) | Done |
| 08 [Who asks for something](tickets/08-who-asks-for-something.md) | Done |
| 09 [What is running](tickets/09-what-is-running.md) | Done |
| 10 [How busy each one is](tickets/10-how-busy-each-one-is.md) | Done |
| 11 [Who uses whose objects](tickets/11-who-uses-whose-objects.md) | Done |
| 12 [Both directions](tickets/12-both-directions.md) | Done |
| 13 [Inside a program](tickets/13-inside-a-program.md) | Done |
| 14 [The path of an object](tickets/14-the-path-of-an-object.md) | Done (owner checks open) |
| 15 [What the review found](tickets/15-what-the-review-found.md) | Done |
| 16 [The plugin of a type](tickets/16-the-plugin-of-a-type.md) | Done |
| 17 [Only for administrators](tickets/17-only-for-administrators.md) | Done |
| 18 [What an object is for](tickets/18-what-an-object-is-for.md) | Done |
| 19 [Type names in the Explorer](tickets/19-type-names-in-the-explorer.md) | Done |
| 20 [The output error is shown](tickets/20-the-output-error-is-shown.md) | The value is to be agreed |
