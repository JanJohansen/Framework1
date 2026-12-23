# Slots across plugins

Result of a prototype, 2026-12-23. The question was whether a plugin that is built separately can fill slots in another plugin with Vue's normal slot syntax, through a generic SDK.

**Yes.** All 36 checks passed. The code is on the branch `prototype/vue-slots`, in `prototypes/vue-slots`.

## How it works

The plugin writes one ordinary Vue component and fills named slots:

```vue
<NodeTemplate>
  <template #title="{ selected }">Lamp: {{ object.name }}</template>
  <template #body><button @click="toggle">{{ object.on ? "On" : "Off" }}</button></template>
</NodeTemplate>
```

`NodeTemplate` comes from the flow SDK and is almost empty. It has a name, `flow.node@1`. When it is shown, it finds the component that the installed flow editor has provided under that name, and passes all slots on to it. The flow editor decides where the title and the body go. Vue does the rest, so no template has to be taken apart.

The generic part is a single function of about 20 lines, `defineTemplate("flow.node@1")`. It knows nothing about nodes or properties, so any plugin can use it to offer a template of its own.

## What was tested

The page used Vue 3.5.48. The plugins were built separately, with Vue 3.4.38 and 3.6.0-rc.20.

| Tested | Result |
| --- | --- |
| Plugins built with an older and a newer Vue fill the slots | Works |
| The flow editor passes data to a slot, such as whether the node is selected | Works, and updates |
| A click in one slot changes another slot of the same component | Works, because it is one component |
| A slot the plugin leaves out shows the default of the flow editor | Works |
| A slot appears or disappears while running | Works |
| A node fills only the body, with a button | Works. Heading, inputs and outputs stay, and the button is below them |
| A node removes its heading and footer by filling them with nothing | Works, but only with help from the SDK. A plain Vue slot shows its default when it is filled with nothing |
| A node replaces everything with one big button, and still places a port where it wants | Works |
| The same plugin in another flow editor with a different layout | Works, without changing the plugin |
| No flow editor is installed | Shows a message, and nothing crashes |
| Property editor: the object UI replaces one field, and the others stay generic | Works |
| Property editor: the object UI makes its own layout and decides where the editor's fields go | Works |
| A plugin on its own Vite server, in a page that is already built and running | Works |
| Editing that plugin's source code | Shown in the page after about 0.1 seconds, with the state kept |
| Installing a plugin while the page is open | Works without a reload |
| A plugin that brings its own copy of Vue | Fails as expected: the value on the screen stops updating, **without any error**. The page can detect it by comparing |

## Compiling at installation

The idea is that a plugin contains the source code of its UI, and that F1 compiles it with its own version of Vue when the plugin is installed.

| Tested | Result |
| --- | --- |
| A plugin written for Vue 3.4, compiled by F1 with 3.5 | Works |
| The plugin that failed because it brought its own Vue, compiled by F1 | Works, because F1 leaves Vue out of every build |
| A plugin that uses a function that is new in Vue 3.6, on F1 with 3.5 | Refused at installation, with the name of the missing function |
| Time for each of these very small plugins | 17 to 41 milliseconds |

The refusal needs a check of our own. The build does not notice a missing function, since Vue is not a part of the build. Large plugins and plugins with many libraries were not measured. Plugins that contain Vue libraries that are already compiled were not tested.

## What to remember

- **All plugins must use the Vue copy of the page.** This confirms the recommendation in [Vue versions across plugins](vue-versions-across-plugins.md). The page must check it, because the failure is silent.
- **The newer version worked, but that is not a promise.** The plugin used no feature that is new in 3.6. Vue does not guarantee this direction.
- **The SDKs do not have to be shared.** Each plugin contained its own copy of them. They meet through the name of the template, so a plugin does not depend on the SDK version of the page.
- **Live updates need two things:** a small addition to the Vite setup, which points `vue` to the page, and the development version of Vue in the page. The SDK should provide both.
- **Vite must not build and serve in the same program.** Building switches the program to production mode, and live updates then silently disappear.

## Another way: Teleport

Vue's `<Teleport>` also places content somewhere else on the page. [According to Vue's documentation](https://vuejs.org/guide/built-ins/teleport.html), the place must already exist when the content is shown, and several contents are simply added after each other. It has no default content and cannot receive data from the place. It suits things like a dialog or a button in a shared toolbar, but not the slots of a node. It was not tested.

## Not tested

- Styling, and whether the styles of plugins affect each other
- Speed with many nodes, such as 200
- A graph library, which must find connection points inside the plugin's part of a node
- Several plugins that all want to fill the same template for the same object
- Updating a plugin that is already loaded
- A plugin in an empty area with its own Vue, the exception in the research report
