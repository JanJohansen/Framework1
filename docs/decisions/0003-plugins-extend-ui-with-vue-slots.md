# Plugins extend each other's UI with Vue slots and one shared copy of Vue

The flow editor and the Explorer must let other plugins decide what is shown in parts of their UI. We use Vue's own slots for this: a plugin offers a named template with slots, and other plugins fill those slots with normal Vue syntax. This works between separately developed plugins, but only if they share one copy of Vue.

F1 therefore compiles the UI of every plugin itself, with its own version of Vue, when the plugin is installed and when F1 is updated. Each plugin also contains a finished build with the Vue it was written for. F1 uses it when it cannot compile the plugin, so an update of F1 does not have to wait for all plugins. In this fallback the two copies of Vue are kept apart: only plain data, functions and HTML elements cross the border, and the plugin can still fill slots. A [prototype](../research/slots-across-plugins.md) confirmed all of this.

## Considered Options

- **Each plugin brings its own Vue** and gets an empty area of the page. Any version works, but the plugin gets no slots.
- **Web components.** Independent of Vue's version in principle, but Vue still has to be loaded for each plugin, and slots cannot pass data back.
- **An iframe for each plugin.** The strongest separation, but slow and awkward with many nodes on the screen.
- **A separate component for each slot**, put together by our own SDK. It would work, but we would be rebuilding what Vue already does, and the parts of a node could not easily share state.
- **Only finished builds, with a rule for which versions of Vue may be used.** Simpler for F1, but Vue does not promise that code from a newer compiler works, and one plugin with the wrong build fails silently.

## Consequences

- F1 contains the build tools, and a plugin contains the source code of its UI.
- The fallback is slower and larger, and Vue's `provide` and `inject` do not work across its border.
- F1 cannot detect a plugin that compiles but behaves wrongly. The user must be able to switch it to the fallback.
- F1 must support older versions of the protocol and of the templates for some time.
- The fallback has been tried with different minor versions of Vue, but not with a different major version.
