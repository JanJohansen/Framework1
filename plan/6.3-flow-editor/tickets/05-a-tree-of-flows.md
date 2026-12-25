# 05: A tree of flows

**What to build:** The user organises the flows in a tree in the left panel, such as Home, then Office, with the flows Lights, Heating and Other in it.

**Blocked by:** 6.2 ticket 05

From the owner, 2026-12-25:

- [x] The flows are a tree with headings that the user makes, with headings in headings
- [x] The tree is in the left panel
- [x] The left panel has three tabs at the top: one for the flows, one for the nodes and one for the objects
- [x] There is a search for whichever of them is chosen
- [x] The button that turns a flow off is in the tree ([6.2 ticket 05](../../6.2-flow-engine/tickets/05-turning-a-flow-off.md))

**Decided** by the owner, 2026-12-25:

- A heading only organises. It has a name, and is saved in F1, so that every browser shows the same tree.
- Flows and headings are moved by dragging them, and stay in the order that the user gives them. A menu on each has rename, move and remove.
- Removing a heading moves what is in it one level up, so that no flow is lost by it.
- The flow that was open last opens again, in place of the page with the list.
- On a phone only the tab with the flows is shown.

**As built:** The menu moves an item one step up or down, through the headings, so that every place can be reached without a mouse. "New flow in it" and "New heading in it" are in the menu of a heading. The search also finds a heading, and then shows everything in it.
