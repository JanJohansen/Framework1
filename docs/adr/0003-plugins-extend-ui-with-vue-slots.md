# Plugins extend each other's UI with Vue slots and one shared copy of Vue

The flow editor and the Explorer must let other plugins decide what is shown in parts of their UI. We use Vue's own slots for this: a plugin offers a named template with slots, and other plugins fill those slots with normal Vue syntax. This works between plugins that are built separately, but only if all of them use the copy of Vue that the page provides. A [prototype](../research/slots-across-plugins.md) confirmed both.

## Considered Options

- **Each plugin brings its own Vue** and gets an empty area of the page. Any version works, but slots cannot cross the border. Kept as the exception for a plugin that cannot follow the version rule.
- **Web components.** Independent of Vue's version in principle, but Vue still has to be loaded for each plugin, and slots cannot pass data back.
- **An iframe for each plugin.** The strongest separation, but slow and awkward with many nodes on the screen.
- **A separate component for each slot**, put together by our own SDK. It would work, but we would be rebuilding what Vue already does, and the parts of a node could not easily share state.

## Consequences

- A plugin is built with the same major version of Vue as the page, and the same or an older minor version.
- A new major version of Vue in F1 means that all plugins with UI must be rebuilt.
- The page must check that a plugin does not bring its own Vue, because the failure is silent.
