# 04: Attributes of each entity

**What to build:** Each entity's attributes are an on-demand output of its device, with the secrets removed.

**Blocked by:** 02

**Status:** done, built with ticket 02 (the entities tests check the on-demand attributes output and the secrets).

**Design:** [Attributes](../../../../docs/home-assistant.md#attributes)

- [ ] `<entity>-attributes` is a `json@1` on demand on the device, with everything Home Assistant says about the entity
- [ ] Secret attributes, and addresses with a token or password, are removed, also inside lists and nested attributes, as before
- [ ] Brightness and colour are converted as before
