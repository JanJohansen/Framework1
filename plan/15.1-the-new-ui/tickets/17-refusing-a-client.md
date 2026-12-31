# 17: Refusing a client

**What to build:** numbers 18 and 19 of [ticket 11](11-the-pages-as-a-user-sees-them.md): a client that waits can be refused, and approving has one button.

**Blocked by:** 11

- [x] "Refuse" blocks a client that waits, also when it tries again and when F1 is restarted
- [x] A refused client is told so, and gets nothing else. It is not counted among those that wait
- [x] Admin lists those that are refused, and an administrator can let one ask again
- [x] An administrator code still lets it in, so that nobody is locked out of F1
- [x] "Is an administrator" is a checkbox beside the name, with one button "Approve"
- [x] The [design](../../../docs/design/protocol.md#refusing-a-client) says how it works

**As built:**

- The name of a client is what is refused. A browser whose saved data is deleted gets a new name, and can then ask again. It still gets nothing without an approval.
- The refused ones are folded away below the clients in Admin, with "Let it ask again" for each.
- It is changed in F1 itself, in the [protocol](../../../docs/design/protocol.md#refusing-a-client), and works for programs, devices and AI agents too.
