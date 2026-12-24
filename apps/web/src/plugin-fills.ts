import { defineComponent, h, onMounted, type Component } from "vue";
import type { AvailableFill, PluginUi } from "@f1/sdk/vue";
import PluginPlace from "./PluginPlace.vue";

/** What a plugin shows in the templates of others, ready to be shown there. To be called once for each UI, since a component that is made again starts again. */
export function fillsOf(plugin: string, title: string, { fills = [] }: PluginUi): AvailableFill[] {
  return fills.map((fill) => ({ ...fill, plugin, component: inPlaceOf(plugin, title, fill.component) }));
}

/**
 * Shows a component of a plugin inside something of another. If it cannot be drawn the first time, it emits `failed` with the reason, and the other
 * decides what to show instead. After that, it is like everything else from a plugin: a click that fails does not have to spoil the rest.
 */
function inPlaceOf(plugin: string, title: string, component: Component): Component {
  return defineComponent({
    name: "PluginFill",
    inheritAttrs: false,
    emits: { failed: (_reason: string) => true },
    setup(_properties, { attrs, emit }) {
      let isDrawn = false;
      onMounted(() => (isDrawn = true));
      return () => h(PluginPlace, { plugin, title, onProblem: (reason: string) => isDrawn || emit("failed", reason) }, { default: () => h(component, attrs) });
    },
  });
}
