# 02: Secret configuration

**What to build:** A text in the configuration can be secret, so that only its owner sees it.

**Blocked by:** 01

**As built:** Logs and history not checked; the owner's receipt of the real value is covered by code only, not by a test.

**Design:** [Configuration](../../../docs/design/core-db.md#configuration)

- [x] A text marked `secret: true` is sent only to the owner of the object, and for a plugin object to that plugin
- [x] Other clients, including administrators in the Explorer, see only whether the text is set
- [ ] A secret text never appears in logs, history or the saved data as plain text in a place other clients can read

## Notes

- The Core DB keeps the real values and the names of the secret fields in the `configs` table (`{values, secrets}`), so a secret stays hidden after a restart, even before the owner has announced its definition again.
- Objects carry only `{set: true}` for a secret field. The owner receives the real value only in the hub's explicit patch to it.
- Not checked: logs and history do not show a secret. The third check stays open until that is tested.
