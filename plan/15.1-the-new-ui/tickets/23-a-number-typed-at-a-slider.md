# 23: A number typed at a slider

**What to build:** a double click on a slider opens a field where the number is typed. The owner asked for it 2027-01-01, since the slider is too coarse for the time after which a speech model is unloaded, from 1 to 1,440 minutes. It holds for every slider, since they are all `SliderControl`.

**Blocked by:** None

- [x] A double click on the slider or its number shows a field with the number selected, in the place of the slider, and so does Enter at the slider
- [x] Enter and leaving the field set the number once. Escape leaves it as it was, and so does an empty field
- [x] The number becomes the nearest one that the slider can have
- [x] It works in the settings of a plugin, in the Explorer, on dashboards and in a flow
- [x] A slider that is disabled has no field
