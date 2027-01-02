import { computed, onScopeDispose, shallowReactive, type Component } from "vue";
import type { Scope } from "@f1/sdk";
import { provideValueTypes, type ValueRenderer } from "@f1/sdk/vue";

/** What a loaded plugin says of a value type, with a control that is ready to be shown anywhere. */
export interface AvailableValueRenderer extends ValueRenderer {
  readonly plugin: string;
}

/** The controls that could not be drawn. `ValueControl` puts them here, and then all of the page has the control of the type that it is based on, as without the plugin. */
export const brokenControls = shallowReactive(new Set<Component>());

/**
 * Tells everything on the page what the value types are based on, and how the plugins show their values. Of several looks for the same type, that of the plugin that owns the type counts, and then the
 * first. It follows what comes and goes. Call it in `setup`, with what `useF1` returned.
 */
export function useValueTypes(f1: Scope, looks: () => readonly AvailableValueRenderer[]): void {
  const types = f1.subscribe({ type: "value-type@1" }, ["definition"]);
  const byName = computed(() => {
    const found = new Map<string, AvailableValueRenderer>();
    for (const look of looks()) if (!found.has(look.valueType) || look.valueType.startsWith(`${look.plugin}.`)) found.set(look.valueType, look);
    return found;
  });
  onScopeDispose(
    provideValueTypes((name) => {
      const { valueType } = (types.data[`value-type/${name}`]?.definition ?? {}) as { valueType?: unknown };
      const { control, text } = byName.value.get(name) ?? {};
      return { valueType, text, control: control && !brokenControls.has(control) ? control : undefined };
    }),
  );
}
