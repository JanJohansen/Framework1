// PROTOTYPE. The generic part: it knows nothing about nodes or properties.
import { defineComponent, h, inject, provide, type Component } from "vue";

// A named place that one plugin implements and other plugins fill or use.
export function defineFrame(name: string) {
  const key = `f1:frame:${name}`;
  const frame = defineComponent({
    name: `Frame(${name})`,
    inheritAttrs: false,
    setup(_properties, { slots, attrs }) {
      const implementation = inject<Component | null>(key, null);
      return () =>
        implementation
          ? h(implementation, attrs, slots)
          : h("em", { class: "missing" }, `No installed plugin provides ${name}`);
    },
  });
  return { frame, implement: (implementation: Component) => provide(key, implementation) };
}
