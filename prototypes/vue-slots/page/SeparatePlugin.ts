// PROTOTYPE. The F1 side of the fallback: shows the real templates for a plugin that runs in its own Vue.
import { Teleport, defineComponent, h, onBeforeUnmount, onMounted, onUpdated, ref, shallowReactive, watch } from "vue";
import { defineTemplate } from "@proto/sdk";
const known = new Map<string, any>();
const templateFor = (name: string) => known.get(name) ?? known.set(name, defineTemplate(name).template).get(name);
export const handleOf = (id: string, object: any) => ({ id, read: () => ({ ...object }), write: (name: string, value: unknown) => (object[name] = value),
  subscribe: (changed: (values: any) => void) => watch(object, () => changed({ ...object }), { deep: true, flush: "sync" }) });

export const SeparatePlugin = defineComponent({
  props: ["plugin", "component", "object", "id"],
  setup(properties: any) {
    const root = ref<HTMLElement>(), open = shallowReactive(new Map<string, any>()); let counter = 0, stop = () => {};
    const same = (a: any, b: any) => JSON.stringify(a) === JSON.stringify(b);
    const border = { newId: () => String(++counter), open: (template: any) => open.set(template.id, template), close: (id: string) => open.delete(id),
      update: (id: string, attributes: any, slots: any) => { const old = open.get(id); if (old && !(same(old.slots, slots) && same(old.attributes, attributes))) open.set(id, { ...old, attributes, slots }); } };
    const show = (template: any): any => {
      const attributes = Object.fromEntries(Object.entries(template.attributes).map(([key, value]: any) => [key, value?.objectId === properties.id ? properties.object : value]));
      return h(Teleport, { key: template.id, to: template.anchor }, [h(templateFor(template.name), attributes, Object.fromEntries(template.slots.map((slot: any) =>
        [slot.name, (data: any) => (slot.empty ? [] : [h(Target, { key: slot.name, send: template.onTarget, templateId: template.id, slotName: slot.name, data: { ...data } })])])))]);
    };
    const inside = (id: string | null, slot?: string) => [...open.values()].filter((t) => (id === null ? !t.parent : t.parent?.id === id && t.parent.slot === slot)).map(show);
    const Target = defineComponent({ props: ["send", "templateId", "slotName", "data"], setup(target: any) {
      const element = ref<HTMLElement>(), send = () => target.send(target.slotName, element.value, target.data);
      onMounted(send); onUpdated(send); watch(() => target.data, send, { flush: "post" }); onBeforeUnmount(() => target.send(target.slotName, null));
      return () => [h("div", { ref: element, style: "display:contents" }), ...inside(target.templateId, target.slotName)];
    } });
    onMounted(() => { stop = properties.plugin.mountPlugin(properties.plugin[properties.component], handleOf(properties.id, properties.object), border, root.value); });
    onBeforeUnmount(() => stop());
    return () => [h("div", { ref: root, style: "display:contents" }), ...inside(null)];
  },
});
