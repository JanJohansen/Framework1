import { defineComponent, h, inject, provide, type Component, type Slots } from "vue";
import { isNothing, provideTemplateAs } from "./templates.ts";

/**
 * Which plugin a part of the page belongs to. The styles of a plugin count only inside an element with `data-plugin` and its name, and end at one with
 * `data-frame`. One with both is where something of another begins.
 *
 * It is found by a name that stays the same, since each plugin has its own copy of this code.
 */
const pluginPlace = "f1:plugin@1";

/** For the page: everything inside the component that calls it in `setup` belongs to this plugin. */
export function providePluginName(name: string): void {
  provide(pluginPlace, name);
}

/** The name of the plugin that the component belongs to. `undefined` for a part of the page itself. */
export function usePluginName(): string | undefined {
  return inject<string | undefined>(pluginPlace, undefined);
}

/** Where `provideTemplateInside` puts who uses the template. */
const templateUserPlace = "f1:template-user@1";

/** For a component that is given to `provideTemplateInside`: the name of the plugin that uses the template, such as the one that an entry in the navigation leads to. Call it in `setup`. */
export function useTemplateUser(): string {
  const user = inject<string | undefined>(templateUserPlace, undefined);
  if (user === undefined) throw new Error("useTemplateUser must be called in setup of what provideTemplateInside was given, and only a plugin can use that template");
  return user;
}

/** A part of the page that belongs to one plugin, inside something that belongs to another. It makes no difference to where anything is. */
const PluginArea = defineComponent({
  name: "PluginArea",
  props: { plugin: String },
  setup(properties, { slots }) {
    provide(pluginPlace, properties.plugin);
    return () => h("div", { style: "display: contents", "data-frame": "", "data-plugin": properties.plugin }, slots.default?.());
  },
});

/**
 * For a plugin that others can add to, such as the Explorer: what they see when they use the template inside the component that calls this in
 * `setup`. `component` shows each slot with `TemplateSlot`. The styles of both plugins then count only in what each of them shows, and
 * neither has to think of it.
 */
export function provideTemplateInside(template: { readonly templateName: string }, component: Component): void {
  const owner = usePluginName();
  provideTemplateAs(
    provide,
    template,
    defineComponent({
      name: `Provided(${template.templateName})`,
      inheritAttrs: false,
      setup(_properties, { attrs, slots }) {
        const user = usePluginName();
        provide(templateUserPlace, user);
        return () => h(PluginArea, { plugin: owner }, () => h(component, attrs, inAreaOf(user, slots)));
      },
    }),
  );
}

/** The same slots, whose content belongs to the plugin. One that is filled with nothing stays so, which `TemplateSlot` must be able to see. */
function inAreaOf(plugin: string | undefined, slots: Slots): Slots {
  const names = Object.keys(slots).filter((name) => !name.startsWith("_") && !name.startsWith("$"));
  return Object.fromEntries(
    names.map((name) => [
      name,
      (data: object) => {
        const nodes = slots[name]!(data);
        return isNothing(nodes) ? nodes : [h(PluginArea, { plugin }, () => nodes)];
      },
    ]),
  );
}
