# 08: Folders and developer terms

**What to build:** What the owner said after trying the second round of the flows. The rest of that round was approved.

**Blocked by:** None

From the owner, 2026-12-25:

- [x] What was called a heading in the tree of flows is called a folder
- [x] The menu of a folder says "New flow" and "New folder", without "in it"
- [x] The Nodes tab has a button at the top that collapses all categories, and expands them again
- [x] Two devices in Theater come before all others when the objects are not grouped, and must be where their names belong. Their names begin with a space in Home Assistant
- [x] The texts about scripts use the terms of developers, not everyday words. What the functions share is called script-local values, and "Say here what happens later" is removed
- [x] The instructions call `setup` and `cleanup` lifecycle hooks. There may be more of them later
- [x] The example with the rooms beside each other can be seen in a flow of the owner

**What is kept:** the tree that the owner has already made, also though its headings are saved under the old name.

**As built:** The Home Assistant plugin leaves out the spaces around the names of devices and rooms, so the order is right everywhere, also in the Explorer. The example is in the repo, and a command adds it to F1 as a flow that is not deployed. The owner approves the command as an administrator, since the assistant does not give itself access to the F1 of the owner. The motion sensors in it are toggles and no lamps are linked.
