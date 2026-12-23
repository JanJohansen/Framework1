# The ID of an object begins with its owner

The ID of a live object is the name of the client that owns it, a slash, and any text the owner chooses: `hue/lamp-3`. The hub can then find the owner of an object that does not exist yet, so a flow can be linked to a lamp before the Hue plugin has started, and nobody has to start in a certain order. Everyone except the hub treats the ID as one text.

## Considered Options

- **A UID alone.** An object could move to another owner without breaking anything that refers to it. But every plugin would have to save the UIDs it has given out, the owner could not be found before it has started, and logs would be hard to read. A plugin can still use a UID as the text after the slash.
- **A domain name as owner**, such as `hue.philips.com`. Unique in the whole world, but an ID only has to be unique in one installation, and not every developer has a domain.

## Consequences

- When a device moves to another plugin, its ID changes, and flows that refer to it must be updated.
- Only one client at a time can use a name, and F1 must refuse to install two plugins with the same one.
- An ID cannot contain a colon, because a colon separates the ID from a path: `hue/lamp-3:outputs.on`.
