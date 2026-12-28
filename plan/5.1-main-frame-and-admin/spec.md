# Spec: main frame and admin plugin

Approved by the project owner, 2026-12-23

This is the first of the four parts of step 5 in the [plan](../README.md#steps-and-parts). Plugins get a place on the page, and the owner can approve clients there instead of with a command. The layout and the look are decided. This spec says what is built now, and settles what the design left open. The choices that were new to the owner are [listed at the end](#choices-made-in-this-spec).

[Main frame](../../docs/design/main-frame.md) · [Protocol](../../docs/design/protocol.md#inputs-calls-and-errors-on-objects) · [Framework SDK](../../docs/design/framework-sdk.md) · [Plugins](../../docs/architecture.md#plugins) · [ADR 0003](../../docs/decisions/0003-plugins-extend-ui-with-vue-slots.md) · [Slots across plugins](../../docs/research/slots-across-plugins.md) · [Glossary](../../GLOSSARY.md)

The prototype is on the branch `prototype/main-frame`, in `prototypes/main-frame`. **Version D is the one to build.** Its code is not to be copied: it has no tests and no error handling.

## Problem Statement

The page can show only lamps, and they are built into it. A plugin author cannot show anything there. A new browser or device can be approved only with a command on the computer where Framework1 runs. An approval can never be withdrawn, so a lost phone keeps its access, and a plugin cannot be stopped without stopping everything.

## Solution

The page becomes a frame that belongs to Framework1: a top bar, a navigation column, a view with a left and a right panel, and a footer. Plugins fill it. The lamps become a plugin with a view, and so does the administration, where the owner approves, disables and withdraws clients, makes administrators and disables plugins.

**It is finished when** tests prove that:

- a plugin that is compiled on its own fills the frame, and the rest of the page still works when that plugin fails
- a client that is approved, disabled, enabled and withdrawn from another client has exactly the access it should have after each step, also after a restart
- a client that is not an administrator can do none of this

The owner has also approved a second device from the page, and switched a lamp in the new lamps view.

## User Stories

### A person at home

1. As a person at home, I want one page with everything in it, so that I do not have to remember several addresses.
2. As a person at home, I want to choose a view in a column on the left, so that I always find it in the same place.
3. As a person at home, I want to hide the names in that column, so that the view gets more room.
4. As a person at home, I want to resize and collapse the panels, so that I see what matters to me.
5. As a person at home, I want each browser to remember my last view, the size of the panels, the names in the navigation and the colours, so that I do it only once.
6. As a person at home, I want a link to open a certain lamp, so that I can bookmark it or send it to someone.
7. As a person at home, I want the back button of the browser to take me to the previous view, so that the page works like any other.
8. As a person at home, I want the page to be dark, with light or the setting of the device as a choice, so that it is comfortable to look at.
9. As a person at home, I want the page to work on a phone, so that I can use it anywhere in the home.
10. As a person at home, I want to see in the footer that the connection is lost, so that I know that values can be outdated.
11. As a person at home, I want to use everything with a keyboard, so that I do not depend on a mouse.
12. As a person at home, I want to see my lamps by room, switch and dim them, and see what went wrong, as I could before, so that nothing is lost in the move.
13. As a person at home, I want to select one room, or only the lamps that are on, so that I find a lamp quickly.
14. As a person at home, I want to see from any view which lamps are on and turn them off, so that I do not have to change view.

### The administrator

15. As the administrator, I want to see in the navigation how many clients are waiting, so that I notice a new device.
16. As the administrator, I want to compare the code on the device with the one on the page, so that I approve the right one.
17. As the administrator, I want to approve a client with one click, so that I do not need a command.
18. As the administrator, I want to make a client an administrator, when I approve it or later, so that I am not the only one.
19. As the administrator, I want to take that away again, so that a mistake can be corrected.
20. As the administrator, I want to disable a client with a switch, so that I can shut it out for a while without losing its approval.
21. As the administrator, I want a disabled client back at once when I enable it, so that nothing has to be done on the device.
22. As the administrator, I want to withdraw the approval of a client that is disabled, so that a lost phone is forgotten for good.
23. As the administrator, I want to disable a plugin, so that I can stop one that causes trouble while everything else runs.
24. As the administrator, I want a disabled client or plugin to stay disabled after a restart, so that it does not come back by itself.
25. As the administrator, I want Framework1 to refuse to disable or demote the last administrator, so that I cannot lock myself out by mistake.
26. As the administrator, I want the command with the administrator code to work as before, so that there is always a way back in.
27. As the administrator, I want nobody but administrators to be able to do any of this, so that a small sensor cannot let in others.
28. As the administrator, I want to see on the page why a plugin does not run or cannot be shown, so that I know what to do.

### Someone with a new or disabled device

29. As someone with a new device, I want to see its code and be let in as soon as someone approves it, so that I only have to wait.
30. As someone with a disabled device, I want to be told that it is disabled, so that I do not wait for an approval that nobody was asked for.

### A plugin author

31. As a plugin author, I want to fill named slots with ordinary Vue code, so that I have nothing new to learn.
32. As a plugin author, I want a plugin with only UI, so that I do not have to write a program that does nothing.
33. As a plugin author, I want plain buttons, fields and tables to look right without a class, so that my UI fits in without work.
34. As a plugin author, I want my own styles to win, and to be able to leave the common look, so that my view can look as I like.
35. As a plugin author, I want my styles not to affect other plugins, and theirs not mine, so that I can test my plugin alone.
36. As a plugin author, I want my UI to share the connection and subscriptions of the page, so that two plugins that show the same lamp cost one subscription.
37. As a plugin author, I want my view to open a panel itself, so that selecting something shows its details.
38. As a plugin author, I want what is selected to be a part of the web address, so that links to my view work.
39. As a plugin author, I want to see a change in my UI at once while I edit it, so that I can work quickly.
40. As a plugin author, I want to offer a call on an object with one function, with its arguments checked, so that others can ask for something and get an answer.
41. As a plugin author, I want to know whether a call failed, was never delivered or may have had an effect, so that I can tell the user the truth.

### A developer of F1

42. As a developer of F1, I want the page to work when any plugin fails, so that the administration can always be reached.
43. As a developer of F1, I want a plugin that needs something the page's Vue does not have to be refused with a clear text, so that it does not fail silently.
44. As a developer of F1, I want the rules about administrators to be in the hub and not in the page, so that no other client can get around them.
45. As a developer of F1, I want the lamps to use nothing but the framework SDK, so that they prove that a plugin needs no special access.

## Implementation Decisions

### Calls

The design is approved in the [protocol](../../docs/design/protocol.md#inputs-calls-and-errors-on-objects) and the [framework SDK](../../docs/design/framework-sdk.md#owning-objects). What is built now:

- **`call`, from client to hub and from hub to owner**, with `from` filled in by the hub. The hub uses a request number of its own towards the owner, and returns the result or the error. Messages from others are not delayed while it waits.
- **The errors** `not-found`, `offline`, `failed`, `result-unknown`, and `timeout` in the caller's own SDK, with `f1Timeout`.
- **A definition can describe calls:** a description, named arguments with a value type each, which can be optional, and the value type of the result. They follow the rules for other ports: two different descriptions of a call are refused with `conflict`.
- **`onCall` in `announce`.** An object has the calls that it has a function for, as with inputs, and shows them in `calls`. The SDK checks the arguments before the function runs, and answers `invalid` if they do not fit. Unlike inputs, calls do not wait for each other, and none is skipped.
- **F1 answers calls on its own objects**, in the hub, by the same rules.
- Call-outs are not built, since they need links.

### Clients

- **`client@1` gets the output `disabled` and four calls:**

| Call | Arguments | Refused when |
| --- | --- | --- |
| `approve` | `administrator`, optional | The client is not waiting |
| `setAdministrator` | `value` | The client is not approved, or it is the last one |
| `setDisabled` | `value` | The client is not approved, or it is the last administrator |
| `withdraw` | None | The client is not disabled |

- **They are calls and not inputs**, because whoever asks must learn at once whether it was refused. An input tells only that the value was passed on.
- **Only an administrator that is not disabled may make them.** Everyone else gets `not-allowed`. What cannot be done now gives `conflict`, with a text that the page can show.
- **The last administrator** is the only approved administrator that is not disabled. Whether it is connected does not matter.
- **The client object of an installed plugin refuses all four.** Its plugin is disabled instead.
- **Disabling and withdrawing end the connections of the client** without the message `close`, so that its SDK connects again by itself. A disabled client then waits. A withdrawn one is new, and waits for approval with its code.
- **`waiting` gets the field `disabled: true`** when that is the reason. The hub sends `welcome` on the same connection as soon as the client is enabled.
- **A disabled client is not shown among those waiting for approval**, and `waiting` on its object stays `false`.
- **The administrator code also enables a disabled client**, since it is the way back in.
- **The objects of a disabled client** go offline and are removed as after a lost connection. Those of a withdrawn client are removed at once, and its secret is forgotten.
- Everything is saved before the caller gets the answer.

### Plugins

- **An installed plugin can have a plugin server, UI, or both.** One without a plugin server has no process, and cannot fail to connect.
- **`plugin@1` gets the outputs `disabled` and `ui`, and the call `setDisabled`.** It replaces the earlier idea of calls to start and stop a plugin. The rules for who may call it are those above.
- **Disabling stops the process and does not start it again**, also after F1 has restarted. A restart that was waiting is cancelled. Enabling starts it at once.
- **The admin plugin cannot be disabled.** The list of installed plugins says so, and the hub does not know its name.
- **`disabled` and `ui` belong to F1.** A plugin may set the other outputs of its own object, as before.
- **`ui` tells the page where the finished UI is.** The address changes when the content does. The output is missing for a plugin without UI and for one that could not be compiled, and `error` then says why.
- The list of installed plugins stays where it is, in the server. Manifests come with installing from outside.

### Compiling the UI of plugins

- **F1 compiles each plugin on its own** with its own version of Vue and Vite, as decided in [ADR 0003](../../docs/decisions/0003-plugins-extend-ui-with-vue-slots.md). It does so at start, and only if the source code of the plugin, the SDK or the version of Vue has changed. The result is kept with the finished page, and never in the folder of the plugin.
- **Vue is left out of every plugin** and comes from the page. After compiling, F1 compares what the plugin imports with what its Vue has. A missing function is named in the `error` of the plugin, and its UI is not offered. The plugin server still runs.
- **The CSS of a plugin is limited to the places it fills**, with `@scope`, both in the finished build and while editing.
- **`bun run dev` serves the UI of the plugins in this repo with Vite**, and an edit is shown at once without losing the state of the page.
- The UI of a plugin is an entry point of its own in its package. It exports the components that it wants to place in the frame.

### Loading it in the page

- **The page finds plugins with a query for `plugin@1`**, and loads the UI of those that are not disabled. A plugin that is disabled disappears from every open page at once, and returns when it is enabled. It uses no other channel and gets no special access.
- **Nothing is loaded before the browser is approved.**
- **When the UI has changed while a page is open**, the page keeps what it has and tells the user that a reload gives the new version.
- **The connection of the page is found by every copy of the SDK.** `useF1` works in a plugin as it does in the page, and identical subscriptions are shared.
- **A plugin that fails does not affect the others.** If it cannot be loaded, or one of its components throws an error, its place shows its name and the error, and the rest goes on.

### Templates

The framework SDK gets a function that defines a template, and the four templates of the frame. They work as in the [design](../../docs/design/main-frame.md#four-templates):

| Template | Slots | Other properties |
| --- | --- | --- |
| `f1.navigation@1` | `icon`, `badge` | `title` |
| `f1.view@1` | `left`, `toolbar`, default, `right`, `footer` | `title`, `left-title`, `right-title`, `edge-to-edge`, and `left-open` and `right-open` with `v-model` |
| `f1.status@1` | Default | |
| `f1.tool@1` | `icon`, and default, which gets `close` | `title` |

- **A panel exists while its slot is filled**, and its button too. When the view does not say whether a panel is open, the user decides.
- **A view gets the rest of the web address** as a property, and changes it with a function of the SDK. The address is `#/<plugin>/<rest>`. The rest can be the ID of an object, slashes included.
- **A view that is closed is removed**, so its subscriptions end. What should be kept is in the address, or remembered by the frame.
- A template that nobody provides shows a short text, and does not fail.

### The frame

- **The layout and colours are those of version D.** On a narrow screen, the navigation is at the bottom, and a panel covers the view.
- **Entries are sorted by title.** A plugin can ask to be at the bottom, which the admin plugin does. Without anything remembered, the first entry is shown.
- **The browser remembers** the last view, whether the names are shown, the colours, and for each view the size of its panels and whether they are open. If the browser refuses to save, everything still works until the page is closed.
- **The choice of colours** is behind an icon of the frame's own at the right end of the top bar: dark, light, or as the device. Dark is what everyone gets.
- **The footer shows the connection**: connected, trying again, or closed for good, with what the user can do.
- **The waiting screen** stays a part of the page, outside the frame. For a disabled client it says so, and shows the field for an administrator code only after a click.
- **The common look** is ordinary CSS in a cascade layer, as [designed](../../docs/design/main-frame.md#common-look). It covers buttons, selects, text fields, checkboxes, switches, sliders and tables. No Vue component is made until something needs one.
- Text has a contrast of at least 4.5 in both settings, and what can be touched is large enough for a finger on a phone.

### The lamps plugin

- A new plugin with only UI: a navigation entry, a view, a status and a tool. It depends only on the framework SDK, and shows lamps from any plugin.
- **Everything the page does today is kept:** what the lamp reports, "Turning on …", errors, offline, and no controls on a lamp that cannot be switched. The existing functions for this move with their tests.
- **The left panel** selects a room, with the number of lamps that are on. **The toolbar** can hide lamps that are off. **The right panel** shows the selected lamp, with brightness, room, types and ID.
- **A switch replaces the button.** It shows what the lamp reports, and moves only when the lamp has changed.
- **The status** is how many lamps are on. **The tool** lists them, with a switch each.

### The admin plugin

- A new plugin with only UI: a navigation entry with a badge, and a view. It depends only on the framework SDK, and uses the calls above.
- **The badge** is the number of clients that wait for approval.
- **Three lists**, as in version D: those waiting, with code, name and description; clients, with connections and the switches Administrator and Disabled; and plugins, with the switch Disabled and what is wrong.
- **Approve has a second choice**, "Approve as administrator".
- **Withdraw appears only for a disabled client.** The switches of the last administrator and of the admin plugin cannot be used.
- Installed plugins are not listed among the clients.
- **In a browser that is not an administrator**, the lists can be read, and nothing can be changed. The view says why.
- A refused call shows its text where it was made.

## Testing Decisions

**A good test** describes what a client, a plugin author or a user can observe, as before.

| What | How it is tested |
| --- | --- |
| Calls, and the rules for approving, disabling and withdrawing | SDK clients on one test hub, with saved data for what must survive a restart |
| What a disabled client is told, and that it returns by itself | The same |
| Calls in the editor | The type check, with examples that must be refused |
| Disabling a plugin, plugins without a plugin server | The server, with small test plugins, as for faulty plugins today |
| Compiling: only when needed, Vue left out, a missing function, `ui` and `error` | The server, with small test plugins that have UI. The test fetches what a page would fetch |
| Templates and slots, a template that nobody provides, sharing the connection | The SDK with the test renderer, which draws in memory |
| The lamps that are under way, and grouping by room | The plain functions that exist, moved |
| Everything that only a browser can show | **New: the page in a real browser**, see below |
| The look, and a phone | By hand, by the project owner |

**One new seam is needed: the finished page in a real browser.** Whether styles stay apart, whether a separately compiled plugin loads, and whether a panel can be dragged cannot be seen anywhere else. In the prototype, this found several faults that were hard to see in the code, such as a panel that did not follow the mouse.

- It starts the real server with a made-up Home Assistant and a few test plugins, and drives the Edge that is installed on the computer, without a window. No dependency is added.
- It has a command of its own, and is not a part of `bun test`, because it needs a browser. It must pass before a ticket that changes the page is finished.
- It tests a few complete paths, not details: approve a second browser, disable it, enable it, withdraw it, disable a plugin, select a lamp, open a link, resize a panel, and a plugin that fails.
- It is divided into parts that run at the same time, each with a browser and a server of its own, and finishes in less than a minute.
- **Learned from the prototype:** turn off Edge's extensions, which disturb the test. Close the browser with a command to itself, since Edge moves to another process when it starts. Refuse to start if an earlier browser still uses the port. Give each command a time limit that says what did not answer.

**The complete example.** An administrator A, and a new client B that owns one object:

| Step | B is | Its object |
| --- | --- | --- |
| B connects | Waiting, with a code | Does not exist |
| A approves it | Connected | Online |
| A disables it | Waiting, and told that it is disabled | Offline |
| F1 restarts | The same | Does not exist, since it is not persistent |
| A enables it | Connected, without doing anything | Online |
| B asks to withdraw A | Refused with `not-allowed` | Online |
| A disables and then withdraws it | Waiting, with a code, as a new client | Does not exist |

## Out of Scope

| Left out | Comes |
| --- | --- |
| The Explorer, `describe`, and the search in the top bar | Part 2 |
| Configuration, the user's tags, and the property editor | Part 3 |
| Object UI from plugins | Part 4 |
| Plugins from outside this repo: manifests, installing and updating | Not planned yet |
| The [fallback](../../docs/architecture.md#developing-and-deploying-plugins-separately) with the plugin's own Vue, and a plugin with its own Vite server | With plugins from outside |
| Call-outs and links | Step 6 |
| Changing the order of the navigation | When there are enough plugins to need it |
| "Turn all off" for lamps, which the prototype had | When the owner asks for it. One wrong click would darken the home |
| Switching anything other than lamps | Part 3 |
| Finer permissions, and protection against the UI of a plugin | Before plugins from strangers are installed |
| Firefox and Safari | Tried by hand if someone in the home uses them |

## Further Notes

### Choices made in this spec

These were new to the owner, who approved them with the spec:

1. **Calls are built completely**, except call-outs, and not only for the administration. The rest is small once the hub can carry them.
2. **A disabled client keeps waiting with an open connection**, so that it returns by itself. Refusing it would mean that someone has to reload the page on the device.
3. **The administrator code also enables a disabled client.**
4. **In a browser that is not an administrator, the admin view can be read but not used.** Every approved client can read all objects already.
5. **The choice of colours is an icon in the top bar.** The prototype had it only in its black bar.
6. **The lamps plugin has the icon with the lamps that are on**, but not "Turn all off".
7. **The page is tested in Edge**, with a command of its own.

### Where the rules are

The new rules are in the design documents since the approval: the calls and `disabled` in the [protocol](../../docs/design/protocol.md#who-may-connect), `onCall` and the [templates](../../docs/design/framework-sdk.md#templates) in the framework SDK, and `plugin@1` in the [architecture document](../../docs/architecture.md#disabling-a-plugin).

### Uncertain

- **`@scope` while editing.** The prototype limited the CSS only in finished builds. If Vite cannot do it while it serves the files, the development page may go without, and must say so.
- **The size of the shared Vue.** The page must provide all of Vue and not only what it uses itself. This makes the first load somewhat larger, which has not been measured.

## Tickets

| Ticket | Status |
| --- | --- |
| 01 [Calling an object](tickets/01-calling-an-object.md) | Done |
| 02 [Calls with a description](tickets/02-calls-with-a-description.md) | Done |
| 03 [Approving from another client](tickets/03-approving-from-another-client.md) | Done |
| 04 [Disabling and withdrawing a client](tickets/04-disabling-and-withdrawing.md) | Done |
| 05 [The page in a real browser](tickets/05-the-page-in-a-real-browser.md) | Done |
| 06 [Templates and one shared connection](tickets/06-templates-and-one-connection.md) | Done |
| 07 [The lamps as a plugin](tickets/07-the-lamps-as-a-plugin.md) | Done |
| 08 [Editing the UI of a plugin](tickets/08-editing-the-ui-of-a-plugin.md) | Done |
| 09 [When the UI of a plugin fails](tickets/09-when-the-ui-fails.md) | Done |
| 10 [Disabling a plugin](tickets/10-disabling-a-plugin.md) | Done |
| 11 [The frame](tickets/11-the-frame.md) | Done |
| 12 [The common look](tickets/12-the-common-look.md) | Done |
| 13 [Panels](tickets/13-panels.md) | Done |
| 14 [The selected lamp](tickets/14-the-selected-lamp.md) | Done |
| 15 [Lamps from every view](tickets/15-lamps-from-every-view.md) | Done |
| 16 [The admin plugin](tickets/16-the-admin-plugin.md) | Done |
| 17 [The health of plugins](tickets/17-the-health-of-plugins.md) | Done |
| 18 [Hiding the browser](tickets/18-hiding-the-browser.md) | Done |
| 19 [Names of clients](tickets/19-names-of-clients.md) | Built. To be tried on the tablet |
