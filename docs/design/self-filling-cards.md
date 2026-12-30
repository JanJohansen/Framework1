# Self-filling cards design

A card on a [dashboard](dashboards.md) that finds its objects by itself, such as all lamps, or everything in a room. The owner approved the design 2026-12-27, and what is built is in the [spec](../../plan/10.2-pages-that-fill-themselves/spec.md). Terms are defined in the [glossary](../../GLOSSARY.md).

```
| [<] Kitchen                             [ ] Full screen  Edit |
+---------------------------------------------------------------+
| Lamps, Kitchen                                                |
| +---------------+ +---------------+ +---------------+         |
| | Ceiling       | | Worktop       | | Window        |         |
| | On       [x]  | | On       [ ]  | | On       [x]  |         |
| | -----o------  | | --o---------  | |               |         |
| +---------------+ +---------------+ +---------------+         |
+---------------------------------------------------------------+
```

## The card

It is a type of card, a **group**. It is placed and resized like any other, and is added with "+ Group" in the list at the left. Its heading can show up to six values, such as the temperature and the humidity of the room, which are chosen in its details.

```ts
{
  type: "group";
  name?: string;
  hidesName?: true;
  find: { type?: string; owner?: string; flow?: string; tags?: { [tag: string]: string } }; // tags: { room: "Kitchen" }
  leavesOut?: string[]; // IDs of objects
  each: { width: number; height: number; ports?: string[]; hides?: string[]; look?: "generic" };
  headings?: string; // a tag, such as "room"
}
```

- **What it shows is chosen with the filters of the list at the left:** the type, where something comes from, [each tag](framework-sdk.md#tags), such as the room, and the flow. A new group begins with what is chosen there. An object must fit all that is chosen, and nothing is shown before something is.
- **The types are all that some object has,** with [the names that the types say](framework-sdk.md#defining-types), such as "Lamps" for `light@1`. With a [shared type](../architecture.md#shared-types), a lamp is found whichever plugin it comes from.
- **The panel lists what is found,** and one leaves out an object by removing its mark. What is left out is saved, and not what is found, so a new lamp appears by itself.
- **It follows the objects.** The page already follows what every object is, for the list, and a group asks for the values only of what it shows.
- **Without a name from the user, it is called what it shows,** such as "Lamps, Kitchen". The name can also be left out.
- **A group has no box around it,** so that what it shows is in line with the other cards.
- **A dashboard for a room has groups with that room.** One cannot choose the room while looking at the dashboard. The owner decided it, 2026-12-27, instead of a choice at the top of the page. [Page links](dashboards.md#the-cards) lead from one room to the next.

## Each object in it

- **Each is a small card inside the group, drawn exactly as [a card of its own](dashboards.md#the-cards).** It has the look for its type, also that of a node in a flow, or else the generic one. For the whole group, one can choose the generic look.
- **What each shows is chosen once for all of them,** as for one card: the heading, the body and the ports. The list has every port that any of them has, once for all objects that call it the same, and says how many have it when not all do. What is saved is therefore what the port is called on the page, and not its name, which Home Assistant makes different for each device. An object without a chosen port leaves it out, such as a lamp that cannot be dimmed.
- **They all have the same size,** which is chosen for the group in the steps of the grid. As many as there is room for are beside each other.
- **They are in the order of their names,** or by a tag with a heading for each of its values, such as the rooms, when that is chosen. What is without the tag comes last. Something with several values is below the first of them.
- **A group from when it knew only rooms** is converted when it is read, and one that is sent by an older page is understood too.

## When there are many or none

- **The group is as high as it needs to be.** The height that the user gives it is the least.
- **When it takes the whole width, everything below it moves down** by as much as it has grown, and keeps its places.
- **When it does not, the cards after it are placed again in the order that they are read,** where there is room, also beside the group. The owner asked for it, 2026-12-27. This happens only when one of them is in the way, and only until the next card that takes the whole width, such as a heading. What comes after that card keeps its places in relation to it.
- **Nothing of this is saved,** so the cards move back when there is less in the group.
- **While editing, it is seen as it will be,** and a card is where one lets it go. Below a group of the whole width, what is saved is the place without what the group has grown. Around a narrower one, moving, resizing or adding a card saves the places as they are seen, since they would otherwise change order again.
- **With nothing to show, it says so** in one line, and keeps its least height.
- **On a narrow screen,** it is as wide as the screen, with fewer beside each other.

## Not in this part

- Scripts that decide what is shown
- A size or a look of its own for a single object in a group. It can be left out and have a card beside it
- A group inside a group
