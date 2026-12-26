import type { Choice } from "./define.ts";
import { defineTemplate } from "./templates.ts";
import type { AnyValueType, RgbColor } from "./value-types.ts";

/**
 * The controls of the common look, for anything that a user sets. They work alike: `label` is what a screen reader reads, `v-model` holds the value,
 * which is `undefined` until something is set, and `disabled` turns them off. Only the names are here, and the page provides the components, so that
 * a change of the look reaches every plugin at once. The styles of a plugin do not change them.
 */
interface Control<Value> {
  label: string;
  /** For a `<label>` that belongs to it. */
  id?: string;
  modelValue?: Value;
  disabled?: boolean;
  "onUpdate:modelValue"?: (value: Value) => void;
}

/** On or off. It keeps showing the value that it is given, so a switch that asks a lamp for something moves when the lamp does. */
export const SwitchControl = defineTemplate<Control<boolean>>("f1.switch@1");

/** A number between two others, with the value beside it. There is a new value when the user lets go, and not all the way. */
export const SliderControl = defineTemplate<Control<number> & { min: number; max: number; step?: number; unit?: string }>("f1.slider@1");

/** One of several values, which are shown by their names. */
export const ChoiceControl = defineTemplate<Control<string> & { choices: readonly Choice[] }>("f1.choice@1");

/** A colour of the type `rgb-color@1`, in a menu that opens below. What is around it must have a `position`, as the rows of the Explorer have. */
export const ColorControl = defineTemplate<Control<RgbColor>>("f1.color@1");

/**
 * The control that fits a value type: one of the others, or a box for a number or a text. There is a new value for each letter that is typed in a text,
 * and `controlFor` tells whether it is one. What is typed can be something that does not fit the type, which `problemWithValue` finds.
 */
export const ValueControl = defineTemplate<Control<unknown> & { valueType: AnyValueType }>("f1.value@1");

/**
 * Tabs, of which one is shown at a time. `v-model` holds the `value` of the tab that is open, and the default slot is what is in it:
 *
 *     <TabsControl v-model="tab" label="Parts of the lamp" :tabs="[{ value: 'control', name: 'Control' }]">…</TabsControl>
 */
export const TabsControl = defineTemplate<{ label: string; tabs: readonly { value: string; name: string }[]; modelValue?: string; "onUpdate:modelValue"?: (value: string) => void }, { default: {} }>("f1.tabs@1");

/**
 * The configuration of an object, with a control for each field, the checks of the value types, and a button that saves. It follows the object by itself, and
 * shows only the values to somebody who is not an administrator. An object without configuration shows nothing.
 */
export const ConfigurationEditor = defineTemplate<{ object: string }>("f1.configuration@1");
