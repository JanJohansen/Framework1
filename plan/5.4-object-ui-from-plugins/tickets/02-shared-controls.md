# 02: Shared controls

**What to build:** The switch, the slider, the list of choices and the colour of the Explorer belong to the common look, and any plugin can use them.

**Blocked by:** nothing

- [x] `SwitchControl`, `SliderControl`, `ChoiceControl`, `ColorControl` and `ValueControl` are in the framework SDK, and the page provides them
- [x] The Explorer uses them itself, and looks as before
- [x] The styles of a careless plugin do not change them

**As built:** A control is a [template](../../../docs/design/framework-sdk.md#templates) without slots, so nothing new was needed to connect them. `controlFor` in the SDK tells which control fits a value type, and the functions for colours are there too.
