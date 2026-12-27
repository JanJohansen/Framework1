# 07: Clients that are not used

**What to build:** the owner found no way to remove clients that are not used any more, such as old browsers, 2026-12-27. There is one, but it is hidden: "Withdraw" is shown only after the client has been disabled.

**Blocked by:** None

**Decided by the owner, 2026-12-27:** a client is removed in one step, after a question, without being disabled first. F1 never removes one by itself.

- [ ] It is seen in the list how a client is removed, and it is done in one step after a question. The protocol design says so too
- [ ] The list says when each client was last connected, which F1 does not save today
- [ ] Old browsers from the same computer can be recognised and removed together
- [ ] The last administrator, and the browser that one uses, are not removed by mistake
