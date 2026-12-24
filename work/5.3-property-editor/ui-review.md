# What the UI reviews of the object panel left open

An AI reviewer looked at the panel of the selected object twice on 2026-12-24. This is what is still open, after what the owner decided about the rest. It is input for [the discussion about the UI](../README.md#next), so nothing here is started before that.

## Found by looking at the page

- **An input that nobody has set looks as if it were off.** The switch says `false` and the slider stands at 0 %, also when the lamp is on at 50 %. An input holds what somebody last asked for, and nobody has asked for anything yet.
- **Two ports can have the same name.** The panel shows only the last part of the port's ID, so a power strip has two outputs that are both called "On".

## From the second review

- Events and on-demand values are under "More outputs", with a Follow button. The owner accepts this, and suggested that they could be shown by themselves while the panel is open. Not decided
- The configuration editor shows a checkbox and a number box where the inputs have a switch and a slider
- The configuration editor shows each description as text, where everything else has it on hover
- On a phone, a long name in the configuration editor takes most of the width
- Moving a slider with the arrow keys sends a command for every step
- The lines between the ports use the colour `--f1-line`, which does not exist, and are almost invisible in dark mode. `ProgramCards.vue` has the same
- Errors have the colour of a warning
- The fields for a new user tag have no layout, and are named only by their placeholder
- Four different distances between rows
- The heading "Other outputs" under "More outputs" says the same twice
- A value that is a list is shown on one line
- Nobody has looked at the panel at the width of a phone
