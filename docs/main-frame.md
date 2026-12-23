# Main frame design

Status: draft, 2026-12-23. The [decisions](#decided-by-the-owner) are the owner's. The rest is proposed, and has been tried in a [prototype](#what-the-prototype-showed).

The main frame is what is always on the page, whichever plugin is shown. Plugins place their UI in it, so that everything looks like one program. Terms are defined in the [glossary](../GLOSSARY.md).

```
+----+----------------+--------------------------------+-----------------+
| E  | Rooms          | [<] Lamps    (toolbar)     [>] | Reading lamp    |
| L  |                +--------------------------------+                 |
| F  |  All rooms     |                                |  On       [x]   |
|    |  Living room   |                                |  Brightness     |
|    |  Kitchen       |   The content of the view      |  ----o-----     |
|    |                |                                |                 |
|    |                |                                |                 |
| A2 |                |                                |                 |
+----+----------------+--------------------------------+-----------------+
| * Connected   Home Assistant: 812 W   4 lamps on           All rooms   |
+------------------------------------------------------------------------+
 navi-  left panel      title, toolbar and content       right panel
 gation
 column                 footer: the connection, what plugins show always,
                        and what the open view shows
```

## Decided by the owner

2026-12-23:

- **Step 5 is built in four parts**, each with its own spec, and the owner tries each one before the next starts:
  1. The main frame and the admin plugin
  2. The Explorer, reading only, with the architecture view
  3. The property editor: configuration, tags, inputs and calls
  4. Object UI from plugins
- **The frame belongs to F1** and is not a plugin. It works even if every plugin fails.
- **A navigation column** on the far left selects the view of a plugin, or the admin page, as in VS Code. A plugin gives its icon and title.
- **A left and a right panel**, which a view fills when it needs them. The user can resize and collapse them.
- **What a panel shows is up to the view.** The right panel is not always the property editor.
- **A footer** shows the connection and the status of different things.
- **The frame is a template with named slots**, which plugins fill, like the [nodes in a flow](architecture.md#when-one-plugin-builds-on-another).
- **F1 provides a small set of its own components and a common look**, as a part of the SDK. A plugin is free to make a UI that looks entirely different.
- **The page with the lamps becomes a plugin** of its own.
- **The UI of a plugin is trusted.** It has the same rights as the browser it runs in, so in the browser of an administrator it could approve a client. Accepted for now. It must be reconsidered before plugins from strangers are installed.
- **An administrator can make another client an administrator**, when approving it or later, and can take it away again. The last administrator cannot be removed from the page. The administrator code remains the way back in.

## Three templates

A plugin fills up to three templates. It can leave out any of them, so a plugin without a view can still show something in the footer.

| Template | Slots | Shown |
| --- | --- | --- |
| `f1.navigation@1` | `icon`, `badge` | Always |
| `f1.view@1` | `left`, `toolbar`, the content, `right`, `footer` | While the view is open |
| `f1.status@1` | The content | Always, in the footer |

```vue
<ViewTemplate title="Lamps" left-title="Rooms" :right-title="selected?.name">
  <template #left>...</template>
  <template #toolbar><button>Turn all off</button></template>
  <LampList />
  <template v-if="selected" #right>...</template>
</ViewTemplate>
```

- **The navigation is a template of its own**, because the entry must be there while the view is closed. The badge can then show how many clients wait for approval.
- **A panel exists while its slot is filled.** A view without panels has no buttons for them either.
- **A view can open a panel itself**, with `v-model:right-open`. Selecting a lamp then shows it, also if the user has collapsed the panel.
- **`edge-to-edge`** removes the space around the content, for a view such as the flow editor.
- **On a phone**, the navigation is at the bottom, a panel covers the view, and the toolbar has a line of its own.

## Common look

**Plain elements get the common look**: a `<button>`, `<select>`, `<input>` or `<table>` in a slot needs no class and no component. This is ordinary CSS that is not scoped. Vue's scoped styles are not in the way, because they limit only what the scoped component itself writes.

| The plugin | How |
| --- | --- |
| Uses the common look | Writes plain elements, and the colours and spacing as variables, such as `var(--f1-accent)` |
| Changes something | Writes its own style, which always wins. The common look is in a cascade layer (`@layer`), which loses to everything outside it, however simple the selector |
| Wants nothing of it | Puts `data-own-look` on an element. The common look stops there |

**The styles of a plugin cannot reach outside it.** A plugin that forgets `scoped` would otherwise change the buttons of everyone. F1 compiles the plugin, so it can put all its CSS inside `@scope`, which limits it to the places that the plugin fills.

Components are needed only for what plain elements cannot do.

## What the prototype showed

The code is on the branch `prototype/main-frame`, in `prototypes/main-frame`. Five made-up plugins, built separately, were shown in two versions of the frame:

- **A, docked panels:** an icon column, and panels with the full height that touch each other.
- **B, top bar and cards:** one bar across the page, icons with their names, and panels as separate cards.

| Tried in Edge | Result |
| --- | --- |
| The same plugins in both versions | Works, without changing a plugin |
| Resizing and collapsing panels, and remembering the size while other views are open | Works |
| The common look in slots, changed by a plugin, and left by a plugin | Works |
| A careless `button { ... }` in one plugin | Changes the buttons of another plugin without `@scope`, and does not with it |
| Setting the font size on the root of the page | A mistake: it changes what `rem` means for every plugin. It belongs on `body` |

**Not tried:** Firefox and Safari, dialogs and menus that are placed outside the plugin's own places, a plugin in the [fallback](architecture.md#developing-and-deploying-plugins-separately), and real data.

## Still open

- Which of the two versions to build
- The order of the entries in the navigation, and what is shown first
- What is remembered when a view is closed or the page is reloaded, such as the size of the panels and what was selected
