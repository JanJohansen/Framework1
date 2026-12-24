# 02: Secret configuration

**What to build:** A text in the configuration can be secret, so that only its owner sees it.

**Blocked by:** 01

**Status:** not started

**Design:** [Configuration](../../../docs/core-db.md#configuration)

- [ ] A text marked `secret: true` is sent only to the owner of the object, and for a plugin object to that plugin
- [ ] Other clients, including administrators in the Explorer, see only whether the text is set
- [ ] A secret text never appears in logs, history or the saved data as plain text in a place other clients can read
