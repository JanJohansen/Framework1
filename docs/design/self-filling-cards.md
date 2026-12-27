# Self-filling cards design

**Proposed 2026-12-27, and not approved or built yet.** A card on a [dashboard](dashboards.md) that finds its objects by itself, such as all lamps, or everything in a room. The owner has decided the [main lines](../../plan/10.2-pages-that-fill-themselves/spec.md). What is open is in the [questions](../../plan/questions.md#to-decide). Terms are defined in the [glossary](../../GLOSSARY.md).

```
| [<] Rooms        Room [ Kitchen v ]     [ ] Full screen  Edit |
+---------------------------------------------------------------+
| Lamps                                                         |
| +---------------+ +---------------+ +---------------+         |
| | Ceiling       | | Worktop       | | Window        |         |
| | On       [x]  | | On       [ ]  | | On       [x]  |         |
| | -----o------  | | --o---------  | |               |         |
| +---------------+ +---------------+ +---------------+         |
+---------------------------------------------------------------+
```

## The card

It is a new kind of card, a **group**. It is placed and resized like any other, and is in the list at the left as "Add a group".

```ts
{
  kind: "group";
  name?: string;
  find: { type?: string; owner?: string; flow?: string; room?: string | { chosen: true } };
  leavesOut?: string[]; // IDs of objects
  each: { width: number; height: number; ports?: string[]; hides?: string[]; look?: "generic" };
  byRoom?: true;
}
```

- **What it shows is chosen with the filters of the list at the left,** where something comes from, the room and the flow, and also the kind, such as lamps. An object must fit all that are chosen.
- **The kinds are the [shared types](../architecture.md#shared-types)** that some object has, with names that people use, such as "Lamps" for `light@1`. So a lamp is found whichever plugin it comes from.
- **The panel lists what is found,** and one leaves out an object by removing its mark. What is left out is saved, and not what is found, so a new lamp appears by itself.
- **It follows the objects as a live query.** It asks for the values of an object only while that is shown.

## Each object in it

- **Each is a small card inside the group, drawn exactly as [a card of its own](dashboards.md#the-cards).** It has the look for its type, also that of a node in a flow, or else the generic one. For the whole group, one can choose the generic look.
- **What each shows is chosen once for all of them,** as for one card: the heading, the body and the ports. The list has every port that any of them has. An object without a chosen port leaves it out, such as a lamp that cannot be dimmed.
- **They all have the same size,** which is chosen for the group in the steps of the grid. As many as there is room for are beside each other.
- **They are in the order of their names,** or by room with a heading for each, when that is chosen. What has no room comes last.

## When there are many or none

- **The group is as high as it needs to be.** The height that the user gives it is the least. The cards below it move down, as when one drags a card onto them, and nothing of this is saved. They move back when there is less in it.
- **While editing, it is seen as it will be,** with the cards below it moved. Saving keeps the places from before that.
- **With nothing to show, it says so** in one line, and keeps its least height.
- **On a narrow screen,** it is as wide as the screen, with fewer beside each other.

## The room of the page

- **A group can follow the room of the page** instead of one of its own. When a dashboard has such a group, the page has a choice of rooms at the top.
- **The room is in the address,** `#/dashboard/board-3:room=Kitchen`, also together with `full`. Without it, the first room is shown.
- **The choice has the rooms where any of these groups has something to show.** A room in the address that is gone is said to be empty.
- **Everybody can choose,** since it only changes what one sees oneself.
- **In full screen, the choice is not there,** since only the cards are. A tablet on the wall has its room from the address.

## Not in this part

- Scripts that decide what is shown
- A size or a look of its own for a single object in a group. It can be left out and have a card beside it
- A group inside a group
