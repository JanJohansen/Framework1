// PROTOTYPE. The generic part: it knows nothing about nodes or properties.
import { Comment, Fragment, Teleport, Text, createApp, defineComponent, h, inject, onBeforeUnmount, onMounted, onUpdated, provide, reactive, ref, shallowReactive, watch, type Component, type PropType, type VNode } from "vue";

// A named place that one plugin implements and other plugins fill or use.
export function defineTemplate(name: string) {
  const key = `f1:template:${name}`;
  const template = defineComponent({
    name: `Template(${name})`,
    inheritAttrs: false,
    setup(_properties, { slots, attrs }) {
      const implementation = inject<Component | null>(key, null);
      const border = inject<any>("f1:border", null);
      if (!implementation && border) return separateTemplate(name, border, slots, attrs);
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

// ---- Fallback: the plugin runs in its own Vue. It uses the same source code, and only plain data, functions and
// DOM elements cross the border. F1 shows the real template, and each side places its pieces in elements of the other.
export const objectKey = Symbol.for("f1:object");
const SlotScope = defineComponent({ props: { place: Object }, setup(properties, { slots }) { provide("f1:place", properties.place); return () => slots.default?.(); } });

function separateTemplate(name: string, border: any, slots: any, attrs: any) {
  const id = border.newId(), parent = inject("f1:place", null), anchor = ref<HTMLElement>();
  const targets = shallowReactive<Record<string, { element: HTMLElement; data: any }>>({});
  let filled: { name: string; empty: boolean }[] = [];
  const attributes = () => Object.fromEntries(Object.entries(attrs).map(([key, value]: any) => [key, value?.[objectKey] ? { objectId: value[objectKey] } : value]));
  const onTarget = (slot: string, element: HTMLElement | null, data: any = {}) => {
    if (!element) { delete targets[slot]; return; }
    if (targets[slot]?.element !== element) targets[slot] = { element, data: shallowReactive({ ...data }) };
    else for (const key in data) if (typeof data[key] !== "function" && targets[slot].data[key] !== data[key]) targets[slot].data[key] = data[key];
  };
  onMounted(() => border.open({ id, name, parent, anchor: anchor.value, attributes: attributes(), slots: filled, onTarget }));
  onUpdated(() => border.update(id, attributes(), filled));
  onBeforeUnmount(() => border.close(id));
  return () => {
    filled = Object.keys(slots).map((slot) => ({ name: slot, empty: isEmpty(slots[slot](targets[slot]?.data ?? {})) }));
    return [h("span", { ref: anchor, style: "display:contents" }), ...Object.entries(targets).filter(([slot]) => slots[slot]).map(([slot, { element, data }]) =>
      h(Teleport, { key: slot, to: element }, [h(SlotScope, { place: { id, slot } }, { default: () => slots[slot](data) })]))];
  };
}

// Called by F1 in the plugin's own build. A handle is the plain form of a live object.
export function mountPlugin(component: Component, handle: any, border: any, element: Element) {
  const local: any = reactive(Object.defineProperty({ ...handle.read() }, objectKey, { value: handle.id }));
  const stop = handle.subscribe((values: any) => { for (const key in values) if (local[key] !== values[key]) local[key] = values[key]; });
  watch(() => ({ ...local }), (now: any, before: any) => { for (const key in now) if (now[key] !== before[key]) handle.write(key, now[key]); }, { flush: "sync" });
  const app = createApp({ render: () => h(component, { object: local }) });
  app.provide("f1:border", border); app.mount(element);
  return () => { stop(); app.unmount(); };
}
