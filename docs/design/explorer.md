# Explorer design

Approved by the project owner, 2026-12-23. The [spec](../../plan/5.2-explorer/spec.md) says what is built and in which detail.

The Explorer is the plugin in which a developer or an administrator sees everything that exists in F1, how it is connected, and can control it. It was built in the parts [5.2, 5.3 and 5.5 of the plan](../../plan/README.md#steps-and-parts). Terms are defined in the [glossary](../../GLOSSARY.md).

## Decided by the owner

2027-01-02: guests do not have the Explorer, with its place in the navigation and its search, since their [role](roles.md) does not have Use on its plugin. Others still see an object beside a flow, as the Explorer shows it, without the buttons that lead there. It is [not a protection](main-frame.md#four-templates).

Before this design: the Explorer is a plugin, it contains the [architecture view](../architecture.md#seeing-the-running-architecture), its search is an [icon in the top bar](main-frame.md#decided-by-the-owner), and the selected object is a part of the web address.

2026-12-23:

### Finding an object

- **Filters and not a tree.** Above the list are the [filters](look.md#filters) that every list has: the room, the type, the owner and the other tags. Each opens a menu with its values and a count. They are combined with each other and with a search field. A tree would force one order on objects that belong in several places.
- **A filter is what a person looks for.** Each tag with few enough values is one, and the Explorer knows no names of tags, so whoever writes a plugin decides. A plugin should give tags that people would look for whichever system the object comes from, such as the room. Facts about where the object comes from belong in its description.
- **A tag whose values are other objects is a link and no filter,** such as `part-of` and `connected-via`. It is at the top of the object, and in "Links to it" at the other end. The same goes for a tag that a user has given.
- **One list in the left panel,** with the name of each object, whether it is online, and its value of [the tag that the app groups by](framework-sdk.md#tags), such as the room, or its type when it has none. It lists what belongs to the home. The [system objects](core-db.md#system-objects), such as types, clients and plugins, are listed when one asks for them, and a search and a link find them too. The owner decided it, 2026-12-31. It was a wide table until 2026-12-24, when the owner wanted the selected object to have the room.
- **The search looks in name, ID, types, tags and owner.** Every word must be found somewhere, so "kitchen light" finds the lights in the kitchen, and matches in the name come first. Words in "double quotes" are found only as whole words next to each other. It does not look in values or descriptions, because the page does not have them for every object. The icon in the top bar and the field above the list search in the same way.
- **A type of a plugin is under that plugin in the filter for owner,** as the owner decided 2026-12-30, although [F1 owns every type](core-db.md#types). A shared type, such as `siren@1`, is under F1.
- **What is chosen in a filter is always shown,** also when no object has it any more. The user could otherwise not see what hides the others.
- **The filters start empty each time the view is opened.** A forgotten filter would make it look as if objects were missing. The web address holds the selected object and its open tab, such as `hue/lamp-3:tab:links`, and whether the architecture view is open.
- **The list shows no values**, only what an object is and whether it is online. The page would otherwise subscribe to values from every object in the home.

### The selected object

- **The Explorer knows nothing about where an object comes from,** such as Home Assistant. Names, order, headings and help texts come from the plugin that owns the object.
- **This is the generic look.** A plugin can change, replace or add to it for its own types, as the [object UI design](object-ui.md) describes. The user can always see the generic look instead.
- **It has the rest of the page**, beside the list. On a phone, one sees either the list or the object. In Architecture it is in the right panel, so that the drawing stays visible.
- **Its top says what it is:** the name, whether it is online, its description, and a small button that shows it in Architecture.
- **Below that are tabs,** as the owner decided 2026-12-26. The one that was open stays open when another object is selected. A tab with nothing in it is left out.

  | Tab | Has |
  | --- | --- |
  | Control | The ports, with their values and controls |
  | Configuration | The configuration |
  | Links | The links to it, and "Subscribers" |
  | About | Its types, tags, owner and ID, and the tags that users have given it. A type also has the plugin that it belongs to, or that it is shared. What is an object itself is a link |
  | Debug | The [debug ports](../architecture.md#debug-ports), when it has any |

- **The ports are in three cards:** "Control" has what can be used, "Readings" what is only read, and "Settings" what the plugin has [said is a setting](core-db.md#settings). Each has the columns Input, Output, Last day and Measured, at the same place in all three. Only in a card where nothing goes in, such as "Readings", the outputs are right beside the names and have the room of the inputs too, since a long text was squeezed into a narrow column far away, as the owner found 2026-12-31. Inputs are to the left of outputs, as on a [node in a flow](../architecture.md#flows). Calls are among the inputs, and events among the outputs. The owner chose it 2026-12-30. A look from a plugin that chooses the ports itself gets them in one card.
- **A call has its arguments beside its name,** each with its own name above its field, and "Run" after them. With little room, they are below the name of the call.
- **A record has a line for each of its fields,** and is written as JSON only when there is more inside them. An empty text or list says "empty", and a list of more than eight lines can be opened.
- **An input and an output with the same name share a row.** They are still two ports. While the object has not done what it was asked for, "asked for" and the value are below the control. Any other port has a row of its own, with nothing where there is no input or no output.
- **"Last day" is a small graph,** or a small clock for what cannot be drawn so small. It is there only when the object has the width for it, as "Measured" is. Otherwise a pointer over a value says how old it is. A click on the value opens its history. The clock is seen when the mouse is over the row or the keyboard is in it, and always on a touch screen.
- **The ports are in the order in which the object describes its outputs.** The Explorer has no rule for what matters most, since only the owner of the object knows it.
- **A port has the name that its description gives it,** or otherwise one made from the last part of its ID.
- **The control of an input shows how the object is.** An input holds what was last asked for, and the output with the same name how it is. The later of the two is shown, so the control follows a lamp that is switched on the wall, and is right when nobody has asked for anything. If a request is refused, the control goes on showing what was asked for until the output changes, and the error is shown below the control. "not set yet" is shown only when neither is known.
- **An input or call that the object does not have right now** cannot be used, such as those of a lamp without contact. A port that is not there right now is last.
- **A boolean is shown as `true` or `false`** everywhere.
- **An object type is shown with its type name,** such as `notification-source@1`, in the list, in the filter Type, at the top of the object and in About, as the owner asked for 2027-01-01. An object with several types shows the first one and the number of the others at the top, such as `light@1 +3`, and all of them in About. The display name, such as "Notification source", is shown on hover, and the search finds both. Dashboards, flows and History show display names.
- **A choice is shown with the name that it has,** such as "Pressed twice". Its value in the protocol is shown on hover.
- **Descriptions are shown on hover:** of a port on its name, and of an object on its name in the list. The configuration has room for them, so there they are below the names.
- **"Subscribers"** lists the clients that subscribe to the object. It was called "Used by", and also listed who had set an input or made a call. Programs and Architecture still show those.
- **Events and on-demand values are followed while the object is open,** and end when something else is selected. Until 2026-12-24 each had a "Follow" button. An event shows the latest one, and those before it can be opened. Those from before the object was opened are in its [history](#the-history-of-an-output). Debug ports are followed only while their tab is open.
- **A colour is chosen without its brightness,** which is an input of its own. A lamp that has a colour and no brightness cannot be made darker.
- **An object that goes offline** has a red triangle and "Offline" in the list, and the same above its ports, with a red background. It keeps its last values, dimmed. When it disappears, the panel says that it does not exist right now, and is filled in again by itself if the object returns. A link to an object that is missing works the same way.
- **Everything that leads to an object is a link:** a type, an owner, or the value of a tag that is the ID of an object. It works backwards too: a type lists its objects, a client what it owns and a plugin also its types, and a device its child devices. The Explorer knows nothing about Home Assistant for this.

### In other plugins

A plugin can show an object in its own view just as the Explorer does, with `ObjectProperties` from the Explorer SDK. The [flow editor](flows.md#the-flow-editor) does so for the selected device.

```vue
<ObjectProperties v-if="isOffered" id="hue/lamp-3" />
```

- **It has the tabs of the Explorer.** A panel that has tabs of its own puts one `part` in each: `control` is the ports, and `about` is the rest, below each other. The subscribers are only in the Explorer itself, as the owner decided 2026-12-26.
- **It is all of the object,** also the [look that a plugin has made](object-ui.md) for it, and the choice between looks. Whoever can control the object in the Explorer can do it here.
- **The history opens over the page,** without changing the web address, which belongs to the other plugin.
- **What leads to something else opens the Explorer there,** such as a type or an owner. A view that can show some objects itself gives `openObject`, which gets the ID of what was clicked, and says whether it has shown it. The flow editor does so for links.
- **The object is followed as long as this is on the page,** so a tab that is not open should not contain it.
- **It is [offered](framework-sdk.md#what-a-plugin-offers) by the Explorer,** so it is gone when the Explorer is disabled. `useIsOffered(ObjectProperties)` tells.

### The history of an output

A click on the value of an output or an event, or on what is under "Last day", opens the [history](core-db.md#history) in a wide window over the page.

- **It shows an hour, a day, a week, a month or a year.** Arrows go one such period back and forward, and "Now" returns to what happens now, which the window follows by itself. A month is 30 days and a year 365.
- **It has a web address of its own,** such as `hue/lamp-3:history:on:day`, with the time when the period ends if that is not now. The back button closes the window.
- **A number is a line with steps,** since a value holds until the next. Where the entries are compacted, the line is the average, and a paler area goes from the lowest to the highest. Above it are the lowest, the average and the highest of the period.
- **True, false and a choice are a coloured band,** with how long each lasted below it. Where the entries are compacted, the height of a colour is how much of the time it had. A choice keeps its colour whatever the period has.
- **Events and texts are a list,** and "Table" shows a graph or a band as a list too. When an event has happened more than 500 times in the period, the list says how many times in each part of it.
- **What is not known is hatched,** such as when F1 was not running.
- **The mouse, a finger or the arrow keys** read the values.
- **Whoever has the access level Change chooses there how the output is recorded,** starts and stops it, and deletes what has been recorded. The list says what the plugin suggests. Everybody else sees how it is recorded.
- **How everything on an object or with a type is recorded** is chosen in the [History plugin](history.md#recording). "Open in History" shows the output in its [browser](history.md#browse), with the same period.
- **At most 500 entries are fetched,** about one for every other pixel. F1 compacts the rest.
- **It is drawn as SVG,** with `d3-scale` for the axes.

### Programs and architecture

The Explorer has three parts: **Objects**, the list and the object above, **Programs**, version C of the prototype, and **Architecture**, version D.

**Programs and Architecture have no left panel.** An object is chosen in Objects or with the search, and stays selected when the part is changed.

The [prototype](#what-the-prototype-showed) changed this part. It was first agreed to draw F1 in the middle with the programs around it, but the owner wants to see how the plugins and browsers interact, and every line then ended at F1.

- **Programs shows what is running, and how busy it is:** a card for each plugin server, browser and device, with how many objects it owns, how many subscriptions it has, and a small graph of its traffic in the last minute, if it had any. The footer has the number of objects.
- **Architecture shows how they interact:** a line goes from the owner of objects to whoever uses them. It follows from the subscriptions, and later from the [links](protocol.md#links) too. Those who only own are on the left, those who only use on the right, and those who do both in the middle.
- **Both directions can be seen:** what a program gets, and what it asks for by setting inputs and making calls. F1 knows the second from [`_requests`](#subscriptions-and-traffic).
- **Every program is closed at first, and can be opened** to see what is inside, such as the devices of Home Assistant. That keeps a very large diagram manageable. Only what somebody uses now is listed, with a line for how many others there are. An object is inside another when one of its tags names it, such as an outlet that is `part-of` a power strip.
- **Something inside a program can be selected**, such as a lamp. Its lines are highlighted, to the program that uses it, or to the part of it, such as a script, if that program is open and the part is known. The hub knows only which client has subscribed, and not which script in it. A link has the IDs of both objects, so the part is known for everything that is linked. For other subscriptions, a line leads to the program.
- **The thickness of a line is the number of objects**, and not the traffic. Programs shows how busy each one is. `_traffic` can be divided by owner later if it is missed.
- **The objects of F1 itself are left out**, with a switch that shows them. Every browser uses the list of plugins, so there would be a line from F1 to each.
- **Both show every connected client**, and each installed plugin whose process should be running but is not, clearly marked. A switch shows the clients that are not connected too.
- **A plugin with only UI is not drawn.** It runs inside the browsers, and F1 does not know which of them use it. It is in the list of objects.
- **When an object is selected**, only its path is shown: the owner, and every client that subscribes to it.
- **The lines of a path say what is sent**, such as `on` and `brightness`. Whether a value is sent only while somebody follows it is not shown in the panel. The owner decided on 2026-12-24 that the sentence about each value was not worth its space in the panel.
- **Dots move along the lines**, and are still for those whose device asks for less motion. Agreed for now.
- **What is drawn is chosen above the drawing**, and not in the top bar, which has no room for it on a tablet.
- **We draw it ourselves**, in SVG and without a graph library.
- **A browser tab is the smallest thing it can show.** The SDK in the page has already combined the subscriptions of its panels, so F1 never hears about each of them.

### Subscriptions and traffic

Each client object, such as `client/kitchen-tablet`, gets three on-demand outputs:

| Output | Holds |
| --- | --- |
| `_subscriptions` | The addresses that the client subscribes to |
| `_traffic` | Messages and bytes per second, in each direction |
| `_requests` | The address of each input and call that the client has used since it connected, and when it last did. Not the values |

- **F1 makes them, and not the plugin.** F1 owns the client objects, and only the hub sees every subscription and request. The author of a plugin does nothing, and a plugin cannot change them. A plugin can have debug ports of its own on its own objects.
- **F1 notes the requests all the time**, unlike the other two, since setting an input or making a call is over at once. Otherwise nothing would be shown to somebody who opens the view a moment later.
- **They are [debug ports](../architecture.md#debug-ports)**, which the underscore says. The architecture view uses them without showing their names.
- **They are sent at most once a second**, and only while somebody looks.
- **They replace the earlier idea of a call that lists the subscriptions.** With a call, the page would have to keep asking. Making every subscription an object was rejected already, because watching them would create more of them. Here, watching costs at most three subscriptions for each client, so it cannot grow without end.

## What the prototype showed

The code is on the branch `prototype/explorer`, in `plugins/explorer`, and its `README.md` says how to start it. It runs in the real main frame, with made-up clients.

| Version | Result |
| --- | --- |
| A, a star around F1 | With 24 programs, or on a phone, it must be scrolled in both directions |
| B, owners to the left and subscribers to the right of F1 | Shows the path of one object well. A program that does both is there twice |
| C, cards below a bar | The one that the owner likes best, for what is running |
| D, who uses what, without F1 | Made after the owner had seen the others, and chosen for the architecture. On a phone it must be scrolled sideways |
| Objects, a table with filters | Looks right to the owner |

**Learned from Objects:** a lamp and its device in Home Assistant have the same name, so the type must be seen beside it. Each object needs a single line in the table.

**Learned from D:** a line must never run behind a program, because it then looks as if it came from there. Lines that pass a column get a place of their own above it.
