# 24: Established terms instead of our own

**What to build:** the terms that the glossary forbade although they are the established ones replace those of F1, in the UI, the documents and the code. The owner agreed to each, 2027-01-02.

**Blocked by:** None

- [x] The format of a dashboard is its **aspect ratio**, and lying and upright are **landscape** and **portrait**
- [x] The level of a notification is its **severity**. "Level" is what a role and an external agent have
- [x] The drawing of a flow is its **flow graph**. Always with the word "flow", since a graph alone is a plotted curve, such as the block Graph
- [x] A ready-made block is a **built-in block**
- [x] The generic look is the **default UI**
- [x] A value look is a **value renderer**
- [x] A call-out is an **outgoing call**
- [x] The navigation column is the **sidebar**
- [x] Main frame and refused stay
- [x] Saved data works as before: names in it, and in released shared types, stay, such as `level` of a notification, `format` of a dashboard and `drawing` in an exported flow
- [x] A test fails when a text on a page uses a replaced term

Finished tickets, decisions and research keep the terms of their time.

**As built:**

- "Direction" of a dashboard became **Orientation**, which belongs with landscape and portrait.
- The argument of `saveDraft` is now `flowGraph`. Agents use the tools of `flow/mcp-tools`, whose arguments are the same.
- The drawing area, `DrawingArea`, keeps its name. It is the control on which flows, teams and the audio overview are drawn.
- The types `DrawnNode`, `DrawnLink` and `DrawnEnd` keep their names, since `GraphNode` and `FlowNode` are taken by components.
- The test "a link on two lines is clicked" failed once while everything was tested, since it removed its folder before its program had ended. It now waits for that.
