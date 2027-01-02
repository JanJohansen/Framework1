import { defineComponent, h, type Component } from "vue";
import type { AvailableFill, Offer, PluginUi } from "@f1/sdk/vue";
import PluginPlace from "./PluginPlace.vue";
import type { AvailableValueRenderer } from "./value-types.ts";

/** What a plugin shows in the templates of others, ready to be shown there. To be called once for each UI, since a component that is made again starts again. */
export function fillsOf(plugin: string, title: string, { fills = [] }: PluginUi): AvailableFill[] {
  return fills.map((fill) => ({ ...fill, plugin, component: inPlaceOf(plugin, title, fill.component) }));
}

/** What a plugin offers to the others, ready to be shown anywhere. To be called once for each UI, as `fillsOf`. */
export function offersOf(plugin: string, title: string, { offers = [] }: PluginUi): Offer[] {
  return offers.map((offer) => ({ ...offer, component: inPlaceOf(plugin, title, offer.component) }));
}

/** How a plugin shows the values of its value types. To be called once for each UI, as `fillsOf`. */
export function valueRenderersOf(plugin: string, title: string, { valueRenderers = [] }: PluginUi): AvailableValueRenderer[] {
  return valueRenderers.map(({ control, ...look }) => ({ ...look, plugin, ...(control && { control: inPlaceOf(plugin, title, control) }) }));
}

/**
 * Shows a component of a plugin inside something of another. If it cannot be drawn the first time, it emits `failed` with the reason, and the other
 * decides what to show instead. After that, it is like everything else from a plugin: a click that fails does not have to spoil the rest.
 */
export function inPlaceOf(plugin: string, title: string, component: Component): Component {
  return defineComponent({
    name: "PluginFill",
    inheritAttrs: false,
    emits: { failed: (_reason: string) => true },
    setup(_properties, { attrs, emit }) {
      let isDrawn = false;
      return () => h(PluginPlace, { plugin, title, onDrawn: () => (isDrawn = true), onProblem: (reason: string) => isDrawn || emit("failed", reason) }, { default: () => h(component, attrs) });
    },
  });
}
