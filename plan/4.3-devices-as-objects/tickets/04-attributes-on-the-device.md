# 04: Attributes of each entity

**What to build:** Each entity's attributes are an on-demand output of its device, with the secrets removed.

**Blocked by:** 02

**As built:** And then undone: the owner decided on 2026-12-24 that attributes are not shown. Only the conversion of brightness and colour is left.

**Design:** [Attributes](../../../docs/design/home-assistant.md#attributes)

- [ ] `<entity>-attributes` is a `json@1` on demand on the device, with everything Home Assistant says about the entity
- [ ] Secret attributes, and addresses with a token or password, are removed, also inside lists and nested attributes, as before
- [ ] Brightness and colour are converted as before
