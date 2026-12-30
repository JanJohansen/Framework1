# 10: Nothing is left of the old look

**What to build:** a theme reaches everything.

**Blocked by:** 06, 07, 08 and 09

- [x] The old variables are gone
- [x] A test finds sizes and colours that are written directly in a component
- [x] The guide for plugin developers says how to use the scales and the components, and how to make a theme
- [x] Workshop is in the print shop, as the example of a theme that changes the shapes
- [x] Everything is seen on a phone, and in Firefox once

## What was found

- **Firefox 143 shows F1 with nearly no look,** since it does not know `@scope`, on which the styles of all plugins depend. Firefox 146 does. It was so before this part too. F1 has not been seen in a newer Firefox, since 143 is what is on the computer of the owner.
- **A theme could not change a switch, a slider or a tab** at first, since their styles were outside the layer of the themes. They are in the same layer now.
