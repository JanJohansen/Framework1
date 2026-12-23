// PROTOTYPE. The generic part: it knows nothing about nodes or properties.
import { Comment, Fragment, Text, defineComponent, h, inject, provide, type Component, type PropType, type VNode } from "vue";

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

// One replaceable part of a template. Vue shows the default when a slot is filled with nothing.
// Here "not filled" gives the default, and "filled with nothing" removes the part, including its border.
const isEmpty = (nodes: VNode[]): boolean =>
  nodes.every((node) => node.type === Comment || (node.type === Text && !String(node.children).trim()) || (node.type === Fragment && isEmpty(node.children as VNode[])));

export const TemplatePart = defineComponent({
  name: "TemplatePart",
  inheritAttrs: false,
  props: { as: { type: String, required: true }, content: Function as PropType<(data: object) => VNode[]> },
  setup(properties, { slots, attrs }) {
    return () => {
      if (!properties.content) return h(properties.as, slots.default?.());
      const nodes = properties.content(attrs);
      return isEmpty(nodes) ? null : h(properties.as, nodes);
    };
  },
});
