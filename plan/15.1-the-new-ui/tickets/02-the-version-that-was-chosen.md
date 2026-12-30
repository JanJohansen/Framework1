# 02: The version that was chosen

**What to build:** version 5 of the prototype, which is version 4 with what the owner said about all of them, so that it can be approved before F1 itself is changed.

**Blocked by:** nothing

It is on the branch `prototype/new-ui`, as [ticket 01](01-four-versions-to-choose-from.md) is, and throwaway code too.

**The dashboard**

- [x] The whole card of a lamp that is on is lighter, in the colour of its light, as in version 1
- [x] The card says the colour temperature, since the owner had to guess what the colour means
- [x] The heading of a room shows its temperature and humidity, as in version 1
- [x] The cards and the structure are those of version 4
- [x] The numbers of a card with only temperature and humidity fill the card

**Admin**

- [x] A client that wants to be approved is highlighted more, as in version 1 or stronger
- [x] Icons for the actions replace the three dots

**The Explorer**

- [x] It is as in version 4, with less space between the objects in the list

**Everywhere**

- [x] What fails has a large triangle and a colour behind it. It is also seen from other pages
- [x] The navigation is as today, and can be made narrow
- [x] The footer is there, with the connection, the status of plugins and the bell
- [x] There are themes without amber
- [x] One theme replaces the whole style of the components, such as button, switch, slider and number, to show that it is possible
- [x] It works on a phone
- [x] The owner has approved it, with the changes in [ticket 03](03-what-the-owner-said-about-version-5.md)

## What it shows

- **A theme can replace the whole style of the components,** and not only the colours. "Workshop" has other buttons, switches, sliders, fields, tabs and numbers, and is 26 lines of styles. The pages do not know of it.
- **What a style cannot do,** such as a slider that is a round dial, needs another component. An app can already [replace a control](../../../docs/design/framework-and-apps.md#replacing-a-control). Whether a theme can do that too is not decided.
- **The lists to choose from** use a new function of the browser, and are tried only in Edge. A browser without it shows its own list instead.
