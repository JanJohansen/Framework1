# 03: Renaming ports in the code

**What to build:** When a port of a script gets another name, the code uses the new one.

**Blocked by:** None

- [x] `inputs.old`, `outputs.old` and `calls.old` are changed in the code, and only those of the right kind
- [x] A longer name that begins in the same way is not touched, such as `inputs.older`
- [x] Links follow, as today
- [x] One undo takes back the name, the code and the links
- [x] A name that another port has is refused in the field, so that two ports are never mixed up in the code
