import type { Component } from "vue";
import type { ValueOf, ValueTypeDefinition } from "./define.ts";

/** How a plugin shows the values of one value type, wherever they are on the page. Make one with `defineValueRenderer`. */
export interface ValueRenderer {
  /** The name of the value type, such as `heating.level@1`. */
  readonly valueType: string;
  readonly control?: Component;
  readonly text?: (value: any) => string;
}

/**
 * Says how the values of a value type are set and written. All plugins then do it so, such as the Explorer, Flows and Dashboards, without knowing the type:
 *
 *     export default definePluginUi({ valueRenderers: [defineValueRenderer(level, { control: LevelControl, text: (value) => `${value} of 5` })] });
 *
 * The control gets the properties of `ControlProperties` and the `valueType`, and emits `update:modelValue` when the user is done, and not on the way. Either can be left out, and is then that of the type
 * that it is based on. So it is too without the plugin, or when the control fails.
 */
export function defineValueRenderer<Type extends ValueTypeDefinition>({ name }: Type, { control, text }: { control?: Component; text?: (value: ValueOf<Type>) => string }): ValueRenderer {
  return { valueType: name, ...(control && { control }), ...(text && { text: text as never }) };
}
