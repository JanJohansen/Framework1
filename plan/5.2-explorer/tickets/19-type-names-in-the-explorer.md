# 19: The Explorer shows type names

**What to build:** the Explorer shows the type name, such as `notification-source@1`, and not the display name of the type. The owner looked at `f1/stopped-plugins`, 2027-01-01, and read "Source of notifications" where the type was expected.

**Blocked by:** None

- [x] The type name is below the name of the selected object. An object with several types shows the first one and the number of the others, such as `light@1 +3`
- [x] About lists all type names, each with a link to the type
- [x] The list shows the first type name of an object without a room, and the filter Type lists type names
- [x] The display name is shown on hover, and the search still finds it
- [x] The display names of the types of the SDK have the words of the type name: "Notification source", "Plugin configuration" and "MCP tools"

## The rule before

A type can define a display name, `names.one` and `names.several`. Every page showed it, also the Explorer, where the type name was only seen on hover. A type without one got a name made from its type name, such as "Heat pump" for `acme.heat-pump@1`. Dashboards, flows and History still show display names, which fit lists such as "Lamps".
