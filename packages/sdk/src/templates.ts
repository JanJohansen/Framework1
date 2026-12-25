import { Comment, defineComponent, Fragment, h, inject, Text, type App, type Component, type DefineSetupFnComponent, type PropType, type SlotsType, type VNode } from "vue";

/** The slots of a template by their names, with the data that each of them gets. `{}` is a slot that gets nothing. */
export type SlotData = Record<string, object>;

/**
 * What a plugin uses to fill the slots of something that is shown by somebody else, such as a node in a
 * flow editor. It is an ordinary component, and it only passes everything on: the page, or the plugin that owns the
 * template, provides the component that is shown. Make one with `defineTemplate`.
 */
export type Template<Properties extends object = {}, Slots extends SlotData = {}> = DefineSetupFnComponent<Properties, {}, SlotsType<{ [Name in keyof Slots]?: (data: Slots[Name]) => any }>> & {
  /** With the version, such as `flow.node@1`. */
  readonly templateName: string;
};

/** The name, and not the template, is what the plugins and the page have in common, since each of them can contain its own copy of this code. */
function placeOf(templateName: string): string {
  return `f1:template:${templateName}`;
}

/** Finds what a plugin offers to all others under the name of a template. It changes when a plugin comes or goes. */
export type FindOffered = (templateName: string) => Component | undefined;
/** Where the page puts it. The name stays the same, since each plugin has its own copy of this code. */
export const offersPlace = "f1:offers@1";

/**
 * Defines a template with a name and a version. The types say which properties it has, and what each of its
 * slots gets:
 *
 *     export const NodeTemplate = defineTemplate<{ title?: string }, { title: {}; body: { selected: boolean } }>("flow.node@1");
 *
 * A plugin can always leave a slot out. Changing the slots is a new version, because plugins that were made earlier go on using the old one.
 */
export function defineTemplate<Properties extends object = {}, Slots extends SlotData = {}>(templateName: string): Template<Properties, Slots> {
  if (!/^[^@\s]+@\d+$/.test(templateName)) throw new Error(`"${templateName}" is not the name of a template. It needs a version, such as "flow.node@1"`);
  const template = defineComponent({
    name: `Template(${templateName})`,
    inheritAttrs: false,
    setup(_properties, { attrs, slots }) {
      const provided = inject<Component | undefined>(placeOf(templateName), undefined);
      const findOffered = inject<FindOffered>(offersPlace, () => undefined);
      return () => {
        const shown = provided ?? findOffered(templateName);
        return shown ? h(shown, attrs, slots) : h("em", `Nothing here can show "${templateName}"`);
      };
    },
  });
  return Object.assign(template, { templateName }) as unknown as Template<Properties, Slots>;
}

/**
 * Decides what the components of an app see when they use the template. The component gets the properties and the slots,
 * and shows each slot with `TemplateSlot`.
 */
export function provideTemplate(app: App<any>, { templateName }: { readonly templateName: string }, component: Component): void {
  provideTemplateAs((place, provided) => app.provide(place, provided), { templateName }, component);
}

/** The same with any function that provides something. */
export function provideTemplateAs(provide: (place: string, component: Component) => void, { templateName }: { readonly templateName: string }, component: Component): void {
  provide(placeOf(templateName), component);
}

/**
 * The place of one slot in the component that a template shows. Use it instead of `<slot>`, which cannot
 * tell a slot that is filled with nothing from one that is left out:
 *
 *     <TemplateSlot as="header" :content="$slots.title" :data="{ selected }">{{ name }}</TemplateSlot>
 *
 * Without content, its own content is the default. When the slot is filled with nothing, the element in `as` is not there
 * either, so that no empty border is left. Without `as`, there is no element.
 */
export const TemplateSlot = defineComponent({
  name: "TemplateSlot",
  inheritAttrs: false,
  props: {
    /** The element around the content. It gets the class and the other attributes. */
    as: String,
    content: Function as PropType<(data: any) => VNode[]>,
    data: { type: Object, default: () => ({}) },
  },
  setup(properties, { attrs, slots }) {
    return () => {
      const nodes = properties.content ? properties.content(properties.data) : (slots.default?.() ?? []);
      if (properties.content && isNothing(nodes)) return null;
      return properties.as ? h(properties.as, attrs, nodes) : nodes;
    };
  },
});

/**
 * Whether a slot has any content, for a template with something that exists only while it has, such as a panel with a button. Call it in the
 * Vue template or in a render function, so that it is asked again when the content changes:
 *
 *     <PanelButton v-if="isFilled($slots.right)" />
 */
export function isFilled(content: ((data: any) => VNode[]) | undefined, data: object = {}): boolean {
  return content !== undefined && !isNothing(content(data));
}

/** A `v-if` that is not shown leaves a comment, and a `v-for` without any rows an empty fragment. */
export function isNothing(nodes: readonly VNode[]): boolean {
  return nodes.every(
    ({ type, children }) => type === Comment || (type === Text && String(children).trim() === "") || (type === Fragment && Array.isArray(children) && isNothing(children as VNode[])),
  );
}
