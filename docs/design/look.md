# The look of F1

How F1 looks, what a theme is, and which components the framework gives to plugins. The owner approved it 2026-12-30. The [main frame](main-frame.md) says what is where on the page, and that stays as it is.

It was chosen with a [prototype](../../plan/15.1-the-new-ui/spec.md) on the branch `prototype/new-ui`, in which version 5 is the one to build.

## Decided by the owner

2026-12-30:

- **No library.** The look and the components are F1's own.
- **Dense.** A card is as small as the others, and what is to be read fills it.
- **What fails is highlighted strongly,** with a red triangle and, on a dashboard and in Admin, a red background. In a long list, such as that of the Explorer, the triangle alone is enough.
- **A sign on an icon says how serious it is:** a red triangle for what fails and a yellow exclamation mark for a warning. The bell has the same signs.
- **What waits for the user is highlighted,** such as a client that wants to be approved.
- **Actions are icons of their own,** and not behind three dots.
- **The navigation and the footer stay** as they are today.
- **There is no light look.** Each theme would otherwise need every colour twice. A light theme can be made later, as a theme like any other.
- **The themes are Night, Lagoon and Violet,** and Night is what everyone begins with. "Workshop" is kept as an example of a theme that changes the shapes too.

## Themes

A theme is one style file with a name. It has two parts, of which the second can be left out:

1. **The variables:** colours, corners, spacing, sizes of text and font. F1 has a value for each, so a theme writes only what is different.
2. **Rules for the components,** when they are to have another shape.

```css
:root {
  --f1-surface: #0a1113;
  --f1-accent: #3fd0c4;
  --f1-radius: 1rem;
}

/* A square switch. */
button[role="switch"] .track { border-radius: 0; }
```

- **Each person chooses for their browser,** at the right end of the top bar, where dark and light were chosen before. The page changes at once, also the screen for approval.
- **An app says which themes it has,** as `themes` with a key, a title and a file for each, and the first is the one that it begins with. Without it, an app has those of F1. The print shop and Agents 1 have one each. The server puts all of them in `/themes.css`, which is loaded before anything is shown.
- **A theme, the common look and the controls are in the same cascade layer,** `f1`. A rule of a theme therefore wins when it is at least as precise as that of F1, and a plain `button { ... }` does not change a switch, a tab or the most important button.
- **A theme changes no layout,** so a plugin does not know which one is chosen.
- **A theme cannot reach what a plugin has decided itself,** as [today](framework-and-apps.md#one-look-for-everything). The more that uses the variables, the more a theme reaches.
- **A control that needs more than styles,** such as a dial instead of a slider, is replaced by the [app](framework-and-apps.md#replacing-a-control) and not by a theme.

### Making a theme

1. **Copy the file of Night,** `framework/main-frame/themes/night.css`, and give the copy a name in the list of themes.
2. **Choose the five backgrounds,** from the darkest to the lightest: the surface, the frame, a card, what is raised on it, and an edge. They are the same colour with more and more light.
3. **Choose one accent,** and the text that is written on it. It is for what is selected, on or most important.
4. **Leave the colours that mean something:** good, warning and bad, and those of the port types. They can be moved a little to suit the others, and must still be green, yellow and red.
5. **Set the corners, the spacing and the font,** which change the character more than another colour does.
6. **Write rules for the components** only if their shape is to be different.
7. **Run the tests.** They check that the text can be read on each background, and that each theme can be told apart in its good, warning and bad.

The [Workshop](../../apps/print-shop/themes/workshop.css) of the print shop is an example of a theme that changes the shapes too: it has levers, filled bars and square corners. `bun run print-shop` starts the shop.

## The scales

The page had about 35 sizes of text, 28 corners and 39 gaps. A theme can only change what is a variable, so everything uses one of these:

| For | Variables |
| --- | --- |
| Text | `--f1-text-small`, `-normal`, `-large`, `-title` and `-number` |
| Spacing | `--f1-step`, and a whole or half number of it |
| Corners | `--f1-radius` for what can be used, and `--f1-card-radius` |
| Height | `--f1-control`, which is larger on a phone |
| Font | `--f1-font`, and `--f1-code-font` |

A test finds sizes and colours that are written directly in a component. The drawing area of the flow editor and what is calculated, such as a graph, are exceptions that it knows.

## Components

Plain elements get the look by themselves, as [today](main-frame.md#common-look), and so do the controls. These are new in `@f1/sdk/vue`:

| Component | What for |
| --- | --- |
| `IconButton` | An action with only an icon. It needs a label, which is also its tooltip |
| `Icon` | One of the icons of F1 by its name, so that a plugin does not draw its own pencil. A plugin can still give a drawing |
| `SeveritySign` | How serious something is: the red triangle or the yellow exclamation mark, alone or on the corner of an icon |
| `ProblemText` | What fails, with the large triangle and the red background |
| `ProgressText` | [What takes time](#progress), such as "Generating" |
| `VideoPicture` | The [video of a camera](video.md#the-picture-on-a-page), which it receives only while it is seen |
| `FittingText` | A value and its unit, as large as its place allows. It measures the text, since a style cannot do that for "false" and "21.5" alike |

- **The signs come from the list of [notification severities](notifications.md#severities),** which has a colour and an icon for each. The icon of a warning becomes the exclamation mark, and that of an alarm the triangle, so that a popup, the bell and the navigation all say it alike. The shapes are different, for those who do not see the colours.
- **The sign in the navigation** is given by the plugin with the slot `badge`, as today. Admin shows the triangle when a plugin fails, and the exclamation mark when a client waits or there is a new version.
- **The lists to choose from** have the look of F1 in Edge and Chrome. A browser that cannot do it shows its own list, and everything works there too.
- **A line of text that says what fails** needs no component: a `<p role="alert">` gets a small triangle and the red background by itself.
- **The chosen one of several,** such as Day among Hour, Day and Week, is a button with `aria-pressed`. What leads to another part of a page is a tab. Its text is as bright as other text, and the open one has a background and a line in the accent colour, since the owner found that tabs were overlooked, 2026-12-31.
- **`--f1-control-fill`** is the colour of a switch that is on and of the filled part of a slider. A card sets it to the colour of its light.
- **Firefox must be version 146 or newer,** from December 2025, and Safari 26, since the styles of F1 use `@scope`. In an older one, F1 works but has nearly no look. It was seen 2026-12-30 in Firefox 143, which was the one at hand.

## Progress

**Everything that can take longer than 1 second shows that it is being done,** as the owner decided 2026-12-31, for all of F1. It is shown from the start, since nobody knows beforehand how long it takes.

- **`ProgressText` from `@f1/sdk/vue`** has a sign that turns and a word such as "Generating". After 3 seconds it also says how long it has taken. With `done` and `all` it is a bar, for what can be measured.
- **It says what is being done now.** When something is loaded first, it says "Loading VoxCPM2" and then "Generating".
- **What is waited for can be stopped** when that is possible, with a button beside it.
- **It ends with a result or with why there is none.** Nothing just stops.

## Filters

Every list is filtered in the same way, as the owner decided 2026-12-31: with `FilterChips`, a row of small buttons that each open a menu.

- **The first two are always seen:** the [tag that the app groups by](framework-sdk.md#tags), such as the room, and the type. The rest are behind "More filters", unless they are used.
- **One that is used is filled,** says what is chosen, as "Room: Kitchen", and has a cross. "Clear all" is there when several are used.
- **One with only one value is left out,** and so is a value that gives nothing with what else is chosen, unless it is chosen itself.
- **On a phone, they are in one row** that is moved sideways, so that the list has the height.
- **The objects that only F1 needs are left out** of the Explorer and of what can be added to a dashboard, until the user chooses "Show system objects". A search looks in all of them. They are the [system objects](core-db.md#system-objects).

## Buttons

- **What makes something new is a filled button with an icon and what it makes,** such as "New dashboard". What is made more seldom beside it, such as a folder, is an `IconButton`.
- **A button that has nothing to do is not there,** such as Deploy when nothing has changed. What stays is placed so that it does not move when others come and go.

## Dashboards

- **The card of a lamp that is on** is lighter, in the colour of its light: its colour if it has one, or else its colour temperature. The card says the brightness and the colour temperature.
- **What is on but is not a lamp** has the accent instead. So has a lamp that can only be turned on and off, since the plugin for dashboards knows no types of a home.
- **A value fills its card,** with `FittingText`. The name is small above it.
- **The heading of a group** can show values, such as the temperature and the humidity of the room. They are chosen in the details of the group.
- **An object that is offline** has the large triangle, "Offline" and when it was last seen, instead of its controls.
