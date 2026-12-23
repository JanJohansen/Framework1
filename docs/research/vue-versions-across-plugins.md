# Vue versions across plugins

Research for [investigation 1](../investigations.md#1-vue-versions-across-plugins), done on 2026-12-23 from documentation and source code only. Nothing was run. Statements marked **Conclusion** are our own reasoning, not something a source says.

"Page" means the page with the flow editor. "Copy" means one loaded instance of the Vue runtime; the same version loaded from two addresses is two copies.

## Short answer

**Recommendation: A as the normal case, with B as the documented exception.** Do not use C or D as the general mechanism.

- **A.** The page provides the only copy of Vue. The framework SDK leaves `vue` out of every plugin build, and the browser finds the page's copy through an import map.
- **The version rule for A.** A plugin must be built with the same major version as the page, and with the same or an *older* minor version. Older is the direction that semantic versioning protects. Newer is the direction that Vue says may fail.
- **B.** A plugin that cannot follow the rule receives an empty element and mounts its own app there. Only plain data and functions cross that border.
- **Checking.** Each plugin states its Vue version in its manifest, and the page checks it before loading any code. Vue itself does not warn about two copies.

**How certain is this?**

| Part | Certainty | Why |
| --- | --- | --- |
| Two copies must not meet in one component tree | High | Vue's source code and maintainers say so |
| A works for the same or an older minor version | High, not absolute | Follows from semantic versioning; Vue broke it once by mistake, in 3.0.8, and repaired it in 3.0.9 |
| A is practical for plugins built separately | High | Directus, Halo and Kirby all do it |
| A works smoothly with the Vite dev server | Medium | Possible, but Vite has no built-in support |
| B is fast enough with 200 nodes | Unknown | No official measurements found |

## Answers

### 1. What does Vue promise about compatibility?

Vue follows semantic versioning, with [documented exceptions](https://vuejs.org/about/releases.html#semantic-versioning-edge-cases):

- **New compiler, older runtime: not promised.** "A newer minor version of Vue compiler may generate code that isn't compatible with the Vue runtime from an older minor version." Vue says this concerns packages that ship compiled components, and that they may need to declare a minimum minor version. That is exactly our situation.
- **Old compiler, newer runtime: not mentioned separately.** It is covered only by the general semantic versioning promise.
- **TypeScript types** may change incompatibly between minor versions.
- **Deprecated features** keep working until the next major version.
- **Experimental features** may change in any release.

The functions that compiled templates import from `vue` are exported under a comment saying that [internal APIs "may change without notice between versions"](https://github.com/vuejs/core/blob/v3.5.48/packages/runtime-core/src/index.ts#L352-L356).

### 2. What breaks in A when the versions differ?

**Plugin built with a newer version than the page.** If compiled code imports a function that the page's Vue does not have, the JavaScript standard requires a [`SyntaxError` before any of the module runs](https://tc39.es/ecma262/multipage/ecmascript-language-scripts-and-modules.html#sec-source-text-module-record-initialize-environment). **Conclusion:** the whole plugin UI fails to load, but the page can catch this, because `import()` returns a promise that is rejected.

Real examples:

| Version | What changed |
| --- | --- |
| 3.2 | Added `createElementVNode`, `createElementBlock`, `normalizeClass` and others. The changelog says code compiled by 3.2 or later ["will not be compatible with runtime < 3.2"](https://github.com/vuejs/core/blob/v3.5.48/changelogs/CHANGELOG-3.2.md) |
| 3.3 | Added `useModel` and `mergeModels`, which [compiled `defineModel` code](https://github.com/vuejs/core/blob/v3.5.48/packages/compiler-sfc/src/script/defineModel.ts) imports |
| 3.5 | Added functions that developers import themselves, such as `useTemplateRef`, `useId` and `onWatcherCleanup` ([exports](https://github.com/vuejs/core/blob/v3.5.48/packages/runtime-core/src/index.ts)) |

The list of [template helper names](https://github.com/vuejs/core/blob/v3.5.48/packages/compiler-core/src/runtimeHelpers.ts) has not grown since 3.2; we compared the tags up to 3.6.0-rc.20. **Conclusion:** today the likelier cause of failure is a developer importing a newer function, not the compiler.

A mismatch can also be silent. Within the 3.5 series, the compiler began passing [a second argument to `setBlockTracking`](https://github.com/vuejs/core/blob/v3.5.48/packages/compiler-core/src/codegen.ts#L1024-L1025) for `v-once`. An older runtime would ignore it without an error.

**Plugin built with an older version than the page.** This should work. Vue keeps old helpers for this purpose: `withScopeId` still exists ["only for backwards compat"](https://github.com/vuejs/core/blob/v3.5.48/packages/runtime-core/src/componentRenderContext.ts#L52-L56). The exception we found is 3.0.8, a patch release that removed helpers and [broke libraries compiled earlier](https://github.com/vuejs/core/issues/3493). A maintainer called it a breaking change that they did not want in a patch release, and [3.0.9 restored them](https://github.com/vuejs/core/commit/37c17091fddb26d54e080d2867102d017f09171f).

### 3. What breaks when two copies meet in one component tree?

Vue keeps its working state in variables inside the module, so each copy has its own.

| Part | Shared between copies? | Effect |
| --- | --- | --- |
| Reactivity tracking ([`activeSub`](https://github.com/vuejs/core/blob/v3.5.48/packages/reactivity/src/effect.ts#L39), [`track`](https://github.com/vuejs/core/blob/v3.5.48/packages/reactivity/src/dep.ts#L105-L111)) | No | **Conclusion:** a value from one copy can be read in the other, but the reader is not told when it changes. The display goes stale without an error |
| Component being rendered ([source](https://github.com/vuejs/core/blob/v3.5.48/packages/runtime-core/src/componentRenderContext.ts#L9)) | No | A plugin component with a `<slot>` crashes, because [`renderSlot`](https://github.com/vuejs/core/blob/v3.5.48/packages/runtime-core/src/helpers/renderSlot.ts#L45) reads this variable. This was [reported with module federation](https://github.com/vuejs/core/issues/4344#issuecomment-899064501), and a maintainer confirmed the cause |
| Component being set up ([source](https://github.com/vuejs/core/blob/v3.5.48/packages/runtime-core/src/component.ts#L732-L770)) | Yes, deliberately | **Conclusion:** `provide`, `inject` and lifecycle hooks can appear to work, which hides the problem |
| Effect scope ([source](https://github.com/vuejs/core/blob/v3.5.48/packages/reactivity/src/effectScope.ts#L4)) | No | **Conclusion:** watchers may not be stopped when their component is removed |
| Markers for fragments, text and comments ([source](https://github.com/vuejs/core/blob/v3.5.48/packages/runtime-core/src/vnode.ts#L65-L73)) | Yes, [since 3.3](https://github.com/vuejs/core/blob/v3.3.0/packages/runtime-core/src/vnode.ts#L49-L58) | Some virtual DOM nodes from the other copy are recognised |

Vue's own comment calls the sharing ["technically incomplete"](https://github.com/vuejs/core/blob/v3.5.48/packages/runtime-core/src/component.ts#L732-L745), and Evan You wrote that duplicate copies ["should be avoided"](https://github.com/vuejs/core/pull/7590#issuecomment-1411728249).

**Does Vue warn?** No. That comment still says it does, but the warning was [removed in February 2023](https://github.com/vuejs/core/commit/c02d8d097) because of possible false alarms.

**Can the SDK detect it?** **Conclusion:** yes. The SDK's build step can make each plugin export one function that it imported from `vue`, and the page compares it with its own. If they are not the same function, the plugin has another copy. The internal list `globalThis.__VUE_INSTANCE_SETTERS__` also reveals the number of copies, but it is undocumented, and in B a second copy is legitimate.

### 4. How is one copy shared in practice?

**In the plugin build.** Vite's [library mode documentation](https://vite.dev/guide/build.html#library-mode) shows how: list `vue` under `build.rolldownOptions.external`. The built plugin then still contains `import … from "vue"`.

**In the browser.** An [import map](https://developer.mozilla.org/en-US/docs/Web/HTML/Reference/Elements/script/type/importmap) tells the browser which file `vue` means. Its limits:

- It must be processed before any module that depends on it, and some browser versions allow only one map per page.
- It does not apply inside web workers.
- The page's own code must use the same file. If Vue is also bundled into the page, there are two copies.
- The page must offer the whole runtime. We measured 44 kB compressed for [3.5.48](https://cdn.jsdelivr.net/npm/vue@3.5.48/dist/vue.runtime.esm-browser.prod.js).

An import map can also give certain plugins another file, through [`scopes`](https://developer.mozilla.org/en-US/docs/Web/HTML/Reference/Elements/script/type/importmap#scoped_module_specifier_maps). **Conclusion:** several B plugins could therefore share one older Vue instead of each bringing its own.

**During development with Vite.** This is the weakest point. The dev server rewrites `import "vue"` to its own prepared copy, and support for leaving it alone is [still an open request](https://github.com/vitejs/vite/issues/6582). A user described the resulting [double copy](https://github.com/vitejs/vite/issues/6582#issuecomment-7466270617) this month. A small Vite plugin of our own is probably needed. [`resolve.dedupe`](https://vite.dev/config/shared-options.html#resolve-dedupe) only helps when everything goes through the same Vite server.

**Module federation** is the alternative.

- With `singleton`, it loads [the highest version offered](https://github.com/module-federation/core/blob/main/apps/website-new/docs/en/configure/shared.mdx) and warns the party with the lower one. **Conclusion:** installing a plugin could then change the page's Vue version, which we do not want.
- Its Vite plugin has an [experimental mode](https://github.com/module-federation/vite#host-provides-all-shared-experimentshostprovidesallshared) that uses an import map, also in development. That mode does not support plugins registered at runtime, so it does not fit us directly. It is still a useful example.

### 5. How does a plugin declare which versions it supports?

- **For installation:** [`peerDependencies`](https://docs.npmjs.com/cli/configuring-npm/package-json#peerdependencies), for example `"vue": "^3.5.0"`. npm recommends a range as broad as possible.
- **At runtime:** Vue exports [`version`](https://vuejs.org/api/general.html#version), and each app has [`app.version`](https://vuejs.org/api/application.html#app-version). The browser never sees `peerDependencies`.

**Conclusion:** the SDK's build should copy the supported range, and the version actually used, into the plugin manifest. The page then chooses A, chooses B, or refuses with a clear message.

### 6. What does B cost, for example with 200 nodes?

- Several apps on one page are [officially supported](https://vuejs.org/guide/essentials/application.html#multiple-application-instances), and Vue recommends them for pages where it controls only some parts.
- Each app has [its own](https://github.com/vuejs/core/blob/v3.5.48/packages/runtime-core/src/apiCreateApp.ts#L224-L244) components, directives, `provide` values and settings. Nothing is inherited from the page, so everything needed must be handed over.
- **Conclusion:** the Vue code is loaded once per file, not once per node. 200 nodes from one plugin mean 200 small apps but one extra copy of Vue. Twenty plugins with their own copies mean twenty copies.
- **Conclusion:** if a B plugin uses the page's copy, reactive values still work across the border. With its own copy they do not, so the border must consist of plain data and functions, such as "mount", "update" and "unmount".

We found no official figures for memory or speed with many apps.

### 7. Would web components (C) solve it?

Not by themselves. Vue can produce them with [`defineCustomElement`](https://vuejs.org/guide/extras/web-components.html#building-custom-elements-with-vue), but the elements still need a Vue runtime, about 16 kB or more according to that page. Either it is shared, with the version rule of A, or every plugin brings its own, as in B.

The documented limits are:

- **Slots** use the browser's own slot syntax, and slots that pass data back (scoped slots) are not supported.
- **Styling:** the component lives in a shadow root, and its styles must be built in a special mode.
- **Data:** attributes are text. Objects must be passed as properties.
- **Provide and inject** work only between custom elements. The source also checks for [the same `VueElement` class](https://github.com/vuejs/core/blob/v3.5.48/packages/runtime-dom/src/apiCustomElement.ts#L303). **Conclusion:** they therefore do not work between two copies.

**Conclusion:** C adds restrictions to every plugin without removing the version question. A single plugin can still use a web component inside B.

**D (iframes)** was not researched further. It stays possible for code that is not trusted, which is a different question.

### 8. Do other libraries have the same problem?

Yes, if they keep shared state or compare identities:

- **Vue Flow** finds its editor through [keys that are unique to each copy](https://github.com/bcakmakoglu/vue-flow/blob/master/packages/core/src/context/index.ts). **Conclusion:** a node that brings its own copy would not find the editor around it.
- **Pinia** keeps the [active store container](https://github.com/vuejs/pinia/blob/v3/packages/pinia/src/rootStore.ts#L26) in a module variable.
- **CodeMirror** has [an error message](https://github.com/codemirror/state/blob/main/src/facet.ts#L549) for several loaded copies of `@codemirror/state`.

**Conclusion:** share a library only when plugins must work *together* through it. Everything else stays inside the plugin. Every shared library adds another version that all plugins depend on, so the list should be very short. Vue libraries inside a plugin must also leave `vue` out of their bundle.

### 9. What is the state of Vue, and what comes next?

- **Stable is 3.5.48**, and **3.6.0-rc.20** is the newest release candidate; both appeared on 2026-12-18 ([releases](https://github.com/vuejs/core/releases)). We found no official date for 3.6.
- **Vue 4:** we found no official announcement in Vue's blog, documentation or repositories. Unofficial claims that work has started could not be confirmed. vue-router 5.7.6 already [accepts Vue `^4.0.0-0`](https://registry.npmjs.org/vue-router/5.7.6), which is not an announcement. Vue promises to announce major versions [ahead of time](https://vuejs.org/about/releases.html#release-cycle).

**Vapor Mode** is a new, optional way to compile components without the virtual DOM. It arrives with 3.6 and affects us, according to the [release notes](https://github.com/vuejs/core/blob/v3.6.0-rc.20/CHANGELOG.md):

- Vapor components work in a normal app only after the page installs `vaporInteropPlugin`. Props, events and slots are covered, but not every special case.
- Vue recommends separate regions for each mode and "avoiding mixed nesting as much as possible".
- The ready-made browser file without Vapor does not contain these functions. The [file with Vapor](https://cdn.jsdelivr.net/npm/vue@3.6.0-rc.20/dist/vue.runtime-with-vapor.esm-browser.prod.js) is 108 kB compressed instead of 49 kB (our measurement).

**Conclusion:** whether plugins may use Vapor is a decision for the page, not for each plugin. Start without it, and let the SDK's build reject it with a clear message.

### 10. What happens when the page moves to a new major version?

All A plugins must be expected to need a rebuild, and possibly code changes. Kirby shows this. Kirby 6, released in November 2026, moved from Vue 2 to Vue 3, and its [guide for plugin developers](https://getkirby.com/releases/6/migration/plugin-developers/vue-3) says that compiled plugins do not run and must be rebuilt.

**Conclusion:** B softens this. Old plugins could keep running with an old copy of Vue in their own element, but only if they were written against the B border. An A plugin that uses the page's slots or `inject` cannot be moved to B automatically.

## How others solve it

| System | Approach |
| --- | --- |
| **[Kirby 6](https://getkirby.com/releases/6/migration/plugin-developers/vue-3)** | A with an import map. "Never bundle your own copy of Vue." If any plugin is in development mode, the page loads the development build of Vue |
| **[Halo](https://github.com/halo-dev/halo/blob/main/ui/packages/ui-plugin-bundler-kit/README.md)** | A with an import map and its own build kit. The kit knows which versions and exports each Halo release offers. It reports a newer or different version but does not fail the build |
| **[Directus](https://github.com/directus/directus/blob/main/packages/extensions/src/shared/constants/shared-deps.ts)** | A with a fixed list of shared packages, including Vue, Pinia and its SDK. The server [bundles all extensions](https://github.com/directus/directus/blob/main/api/src/extensions/manager.ts) and points `vue` at the page's file. In development, extensions go [through the page's Vite server](https://github.com/directus/directus/blob/main/app/vite.config.js) |

All three share one copy and give plugin authors a prepared build tool. We did not find a documented B fallback in the sources we read.

## What a prototype must still show

Use a page with one slot, and plugins that each show a live value and contain a `<slot>`.

1. **A, older:** a plugin built with Vue 3.4 on a page with 3.5.48. Expected: works.
2. **A, newer:** a plugin built with 3.6.0-rc.20 on a page with 3.5.48, once with ordinary code only and once importing a function that is new in 3.6. Expected: the second fails to load, and the page shows a clear message and keeps running.
3. **Two copies by accident:** a plugin that bundles its own Vue, placed directly in the slot. Confirm the stale values and the slot crash, and that the SDK's check catches it first.
4. **Development:** page and plugin each on their own Vite dev server, with one copy of Vue and working hot reload. This is the greatest risk in A.
5. **Development and production mixed:** a plugin in development mode on a production page, and the reverse.
6. **B, border:** the same plugin through "mount, update, unmount", once with the page's copy and once with its own. Check that everything is cleaned up after removal.
7. **B, cost:** 200 nodes as A, as B with the shared copy, and as B with a separate copy. Measure start time, memory, and speed while moving the canvas and updating values.
8. **Import map scopes:** two B plugins sharing one older copy of Vue, including a plugin installed while the page is open.
9. **Graph library:** a node component that uses the connection points of the chosen graph library, to see whether the SDK must share that library or wrap it.
10. **Vapor (later):** one Vapor component in a normal slot, after 3.6 is stable.
