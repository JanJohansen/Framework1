# 23: A number typed at a slider

**What to build:** a click on the number of a slider opens a field where it is typed. The owner asked for it 2027-01-01, since the slider is too coarse for the time after which a speech model is unloaded, from 1 to 1,440 minutes. It holds for every slider, since they are all `SliderControl`.

It was a double click at first. The owner found a single click on the number better, 2027-01-01.

**Blocked by:** None

- [x] A single click on the number shows a field with the number selected, in the place of the slider
- [x] A double click on the slider does the same, and so does Enter, since the Explorer and some cards show the number beside the slider and not in it
- [x] Enter and leaving the field set the number once. Escape leaves it as it was, and so does an empty field
- [x] The number becomes the nearest one that the slider can have
- [x] It works in the settings of a plugin, in the Explorer, on dashboards and in a flow
- [x] A slider that is disabled has no field
