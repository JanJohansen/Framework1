# 02: Fixed values

**What to build:** An input that nothing is linked to has a field in the panel, where a fixed value is written.

**Blocked by:** None

- [x] Each input of a block has a field that suits its type, and it can be empty
- [x] The value is there when the flow starts, also after a restart of F1
- [x] While the input is linked, the link decides, and the panel says so. When the link is removed, the fixed value is used again
- [x] The node in the drawing shows the fixed value, so that it can be seen without selecting the node
- [x] A value that no longer fits is left out, such as when the type of the input is changed
- [x] Undo, copying and discarding the draft include it
- [x] Devices have no such field
