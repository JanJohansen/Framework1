# Spec: switching lamps

**Status:** draft, 2026-12-23. Waiting for the project owner to approve it, and to settle the [four choices](#choices-for-the-owner)

This is the last part of step 4 of the [plan](../../docs/architecture.md#plan), after the [first working slice](../first-working-slice/spec.md), which only reads. It adds the first way to change something: **inputs**. Most of the design is approved already. This spec says which part is built now, and settles what the design left open.

[Protocol](../../docs/protocol.md#inputs-calls-and-errors-on-objects) · [Framework SDK](../../docs/framework-sdk.md#owning-objects) · [Core DB](../../docs/core-db.md#an-object) · [Home Assistant plugin](../../docs/home-assistant.md#connecting) · [How Home Assistant handles commands](../../docs/research/home-assistant.md#commands) · [Glossary](../../GLOSSARY.md)

## Problem Statement

The page shows that a lamp has been left on, but nobody can turn it off there. A plugin author can show things, but cannot let others control them.

## Solution

Each lamp on the page gets a button that turns it on and off, and a slider if it can be dimmed. The page always shows what the lamp itself reports, and says so when a request is under way or has failed. Home Assistant is still only read until the administrator turns on switching.

**It is finished when** tests prove that:

- one request from a browser gives exactly one command to Home Assistant, and every open page then shows what the lamp reports
- nothing but read commands is sent while switching is turned off

The owner of the project has also switched and dimmed one of their own lamps from the page.

## Choices for the owner

The rest of the spec is written as if the recommendations are accepted.

| # | Question | Recommended | Alternative |
| --- | --- | --- | --- |
| 1 | How is switching turned on? The design has a setting on the plugin's object, but configuration is not built until step 5 | `HOME_ASSISTANT_SWITCHING=on` in `.env`, next to the address and the token. It moves to the plugin's object together with them | Build configuration first, which makes this spec much larger |
| 2 | What can be switched? | Only lamps. The page shows nothing else, so nothing else could be tried by hand | Everything with `switchable@1`: also outlets, fans, scripts, automations and sirens |
| 3 | What can be set on a lamp? | On and off, and brightness | Also colour temperature, for 25 of the 35 lamps, and colour, for 2 |
| 4 | Are calls and call-outs included? The first spec put them here | No. A lamp needs only inputs. Calls come in step 5, where the admin plugin needs them to approve clients | Build calls now, without anything that uses them |

## User Stories

### A person at home

1. As a person at home, I want to turn a lamp on and off from the page, so that I do not have to walk to the switch.
2. As a person at home, I want to dim a lamp from the page, so that I can choose how much light I get.
3. As a person at home, I want to set the brightness of a lamp that is off, and have it turn on, so that I need only one step.
4. As a person at home, I want the page to show what the lamp reports and not what I asked for, so that I can trust it.
5. As a person at home, I want to see that a request is under way, so that I do not press again.
6. As a person at home, I want to see on the lamp why it could not be switched, so that I know what to do.
7. As a person at home, I want such a message to disappear when the lamp works again, so that I am not misled by an old one.
8. As a person at home, I want every open page to show the change, so that everyone in the home sees the same.
9. As a person at home, I want no button on a lamp that cannot be switched right now, so that I do not try in vain.
10. As a person at home, I want a request that could not be delivered to be forgotten, so that a lamp does not turn on hours later.
11. As a person at home, I want to use the button and the slider with a finger, a mouse or a keyboard, so that the page works on every device.

### The administrator

12. As the administrator, I want F1 to change nothing in Home Assistant until I allow it, so that an update does not surprise me.
13. As the administrator, I want to turn switching on and off in `.env`, so that I decide it where I set the address and the token.
14. As the administrator, I want F1 to be able to send only a few named commands, so that a fault cannot restart Home Assistant or open a door.
15. As the administrator, I want each command to be about one named lamp, so that a fault cannot switch the whole home.

### A plugin author

16. As a plugin author, I want to describe inputs in a type, so that others know what they can set.
17. As a plugin author, I want one function for each input, with the value checked in the editor, so that I only write what is special for my plugin.
18. As a plugin author, I want values that do not fit the definition to be refused before my function runs, so that I do not have to check them.
19. As a plugin author, I want to throw an error with a text and have it shown on the object, so that the user sees it without more work from me.
20. As a plugin author, I want only the latest value when many arrive while I am busy, so that a slider does not leave me far behind.
21. As a plugin author, I want to say that an input cannot be used right now, so that nobody asks for what I cannot do.
22. As a plugin author, I want to correct an input, so that a thermostat can show 30 when somebody asked for 90.
23. As a plugin author, I want my page to get an error at once when the owner is not there, so that I can tell the user.
24. As a plugin author, I want to test inputs against the test hub, so that a passing test means that they work in F1.

### A developer of F1

25. As a developer of F1, I want only the owner to change outputs, also now that others can set inputs, so that an output is always what the owner reports.
26. As a developer of F1, I want the same value to be passed on each time somebody asks for it, so that a lamp turned off at the wall can be turned on again from the page.
27. As a developer of F1, I want the owner to know which client asked, and the hub to fill that in, so that it cannot be faked.
28. As a developer of F1, I want a plugin that restarts not to carry out old requests again, so that a restart changes nothing in the home.

## Implementation Decisions

### Inputs in the hub and the Core DB

- **A client sets an input with `patch`**, as designed. Every approved client may do it.
- **An object shows which inputs it has right now**, in the same way as its outputs: `inputs: { on: {} }`. A lamp that cannot be switched has none, although its type `switchable@1` describes one. The page therefore needs only the object to know whether to show a button.
- **The hub checks a request in this order:** the object must exist, the owner must be connected, and the object must have the input. Otherwise the sender gets `not-found`, `offline` or `not-found`. A patch with several inputs is accepted or refused as a whole. The owner counts as gone at once, and not after the 2 seconds before objects are marked offline.
- **An accepted request is stored, sent to those who subscribe to the object, and passed on to the owner** as a `patch` with `from`. The reply says only that it was passed on.
- **A request is passed on even if the input already has that value**, because the input holds what somebody last asked for and not how the lamp is now.
- **F1 sets the timestamp of a request**, so that the clock of a phone does not matter. `null` as a value is refused with `invalid`.
- **When the owner writes to an input of its own object, nothing is passed on.** A value corrects the input, an empty input makes it available, and `null` removes it.
- **When an object is announced again**, inputs that it still has keep their value, and the owner is not asked again.
- **When the owner reads slowly**, requests are combined like other states, so that the latest value of each input arrives. They are never mixed with updates that the owner gets because it subscribes to its own object.
- **Types and single objects can describe inputs**, with the port type state. They follow the rules for outputs: two different descriptions of an input are refused with `conflict`, and others can add an input to a shared type. Types that were saved before this version get their inputs that way.

### Framework SDK

- `defineType` and `definition` accept `inputs`, and `announce` accepts `onInput`. The values are checked in the editor. An object has the inputs that it has a function for.
- **Before the function runs, the SDK checks the value** against the definition: its form, its limits and its choices. A value type that the SDK does not know is passed on unchecked.
- **The function can return a promise.** The SDK runs one at a time for each input. If more values arrive in the meantime, it continues with the latest and skips the rest.
- **An error becomes a text in the `error` output**, with the name of the input first: `brightness: 150 is above the highest value, 100`. The SDK keeps these texts apart from those that the author sets, and sends both.
- **Such a text is removed** when a later value for the input succeeds, or when the output with the same name gets a new value. A lamp that is turned on at the wall then does not keep an old error.
- A request that arrives for an input that has just been removed is ignored.

### Shared types

`switchable@1` gets the input `on`, and `dimmable-light@1` the input `brightness`. Both have the same value type as the output. The versions stay 1, as agreed.

### Home Assistant plugin

- **Without the setting, no object has inputs**, and the plugin can send only read commands, as today. A setting with any other value than `on` or `off` is reported on the plugin's own object, and counts as off.
- **With it, two commands are added to the fixed list:** `light.turn_on` and `light.turn_off`. The list names both the domain and the service, because `call_service` alone would allow everything, also restarting Home Assistant. Every command names exactly one entity.
- `on` gives `light.turn_on` or `light.turn_off`. `brightness` gives `light.turn_on` with the brightness converted from 0 to 100 % into 0 to 255. A value above 0 becomes at least 1.
- **Setting the brightness turns the lamp on, and 0 turns it off.** That is how Home Assistant works, and it is kept.
- **A lamp has no inputs while Home Assistant has no contact with it, or while there is no connection to Home Assistant.** Home Assistant would answer that all is well and do nothing. The object already says what is wrong.
- **The outputs change only when Home Assistant reports it**, never because of the request.
- If Home Assistant refuses a command, or does not answer within 10 seconds, the object says so. The token never appears in the text.

### The page

- **The button says what it does:** "Turn off" when the lamp is on, and otherwise "Turn on", also when the state is unknown.
- **The slider sends when it is released**, and not while it moves. It is shown for lamps that have the input `brightness`. For a lamp that is off, it stands at 0.
- **After a request, the lamp shows "Turning on …"** or something like it until it reports what was asked for or gets an error. After 10 seconds, the page shows only the reported state again. Only the page that asked shows this.
- If the request is not accepted, the reason is shown on the lamp until the next attempt.
- There is no button and no slider while the page has no connection to F1, or while the lamp is offline.

## Testing Decisions

A good test describes what a plugin author, a page or Home Assistant can observe, as in the first slice. **No new seam is needed.**

| What | How it is tested |
| --- | --- |
| Inputs: passing on, refusing, repeating, correcting, announcing again, slow owners | SDK clients on one test hub |
| `onInput`: checks, errors, one at a time | The same |
| Types in the editor | The type check, with examples that must be refused |
| Home Assistant plugin | The fake Home Assistant at one end and an SDK client at the other. The fake one gets the two commands, can refuse them, and does nothing for an entity that is `unavailable`, like the real one |
| That nothing is changed without the setting | The fake Home Assistant has received only read commands after a client has tried to switch a lamp |
| When the page stops waiting for a lamp | A plain function, like the one that groups lamps by room |
| The page itself | By hand, by the project owner, with one of their own lamps |

**The complete example.** Two browsers show the same lamp, which is off.

| Step | Commands to Home Assistant | Both browsers show |
| --- | --- | --- |
| Browser 1 asks for on | 1 | Off |
| Home Assistant reports that the lamp is on | 1 | On |
| Somebody turns it off at the wall | 1 | Off |
| Browser 1 asks for on again | 2 | Off, until the lamp reports |

## Out of Scope

| Left out | Comes |
| --- | --- |
| Calls and call-outs, with `f1Timeout` | Step 5, with the admin plugin |
| Configuration, and the setting on the plugin's object | Step 5, with the Explorer |
| Switching anything other than lamps | When a page can show it, step 5 |
| Colour temperature and colour, also as inputs on the shared types | With the property editor |
| How long a change takes, such as a slow fade | Not planned yet |
| Links to inputs, and stream inputs | Step 6, and not planned yet |
| Default values for inputs | With configuration |
| Keeping an input for a device that sleeps | With the first small device |
| Finer permissions, such as a client that may only look | Not planned yet |

## Further Notes

**New in the design.** These are not in the approved documents, and are added to them when the spec is approved:

1. An object shows which inputs it has right now, and the owner can remove and return them.
2. A request with the same value as before is still passed on.
3. The SDK handles one value at a time for each input, and skips those that have been overtaken.
4. When the text about a failed input disappears.

**Every approved browser can switch the lamps** once the setting is on, because finer permissions do not exist yet.

**What Home Assistant does** was read in the source code of version 2026.12.3. The owner's installation had version 2026.11.0, and no command has been tried on it. The first real one is sent when the owner tries the page.
