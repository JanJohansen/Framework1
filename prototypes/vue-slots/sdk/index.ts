// PROTOTYPE. The generic part: it knows nothing about nodes or properties.
import { defineComponent, h, inject, provide, type Component } from "vue";

// A named place that one plugin implements and other plugins fill or use.
export function defineTemplate(name: string) {
  const key = `f1:template:${name}`;
  const template = defineComponent({
    name: `Template(${name})`,
    inheritAttrs: false,
    setup(_properties, { slots, attrs }) {
      const implementation = inject<Component | null>(key, null);
      return () =>
        implementation
          ? h(implementation, attrs, slots)
          : h("em", { class: "missing" }, `No installed plugin provides ${name}`);
    },
  });
  return { template, implement: (implementation: Component) => provide(key, implementation) };
}
