# 11: Only what people look for

**What to build:** The filters, and the top of an object, have only what makes sense for whatever F1 shows, and nothing that comes from inside Home Assistant.

**Blocked by:** None

The Explorer has no field of its own for "Integration" or "Device id". It shows every [tag](../../../GLOSSARY.md) that the owner of an object gives it, and makes a filter of each tag with few enough values. Whoever writes the plugin therefore chooses what can be filtered by. Two things went wrong: the Home Assistant plugin gives tags that only somebody who knows Home Assistant looks for, and the Explorer makes filters of tags that are links to other objects.

- [x] There is no filter for a tag whose values are other objects, such as "Device id" and "Connected via". They are links, and are still at the top of the object and in "Links to it"
- [x] That is a general rule of the Explorer, which still knows nothing about Home Assistant
- [x] Devices have no `integration` tag any more. Where a device comes from is in its description, such as "through Matter"
- [x] The tag `device-id` is called `part-of`, since that is what it means
- [x] The design says which tags a plugin should give: what a person would look for, whichever system the object comes from, such as the room. Facts about where it comes from belong in the description
- [x] The filters that are left with the owner's home are owner, type and room, and the user's own tags
